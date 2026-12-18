import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getClientInvoice, addClientPayment, cancelClientPayment, updateClientInvoiceStatus, deleteClientInvoice } from '../../services/invoices';
import { getSettings } from '../../services/settings';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { formatCurrency, formatDate, todayISO } from '../../utils/format';
import { computeInvoiceStatus } from '../../utils/invoice';
import { printClientInvoicePDF } from '../../utils/pdf';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import type { Settings } from '../../types/database';

export default function ClientInvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<Awaited<ReturnType<typeof getClientInvoice>> | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pay, setPay] = useState({ payment_date: todayISO(), amount: 0, payment_method: 'espèces', reference: '', notes: '' });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = () => {
    if (!id) return;
    getClientInvoice(id).then(setData).catch((e: Error) => setError(e.message));
  };
  useEffect(load, [id]);
  useEffect(() => { getSettings().then(setSettings).catch(() => {}); }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState />;
  const { invoice: f, payments } = data;
  const valid = payments.filter((p) => !p.cancelled_at);
  const paye = valid.reduce((s, p) => s + Number(p.amount), 0);
  const reste = f.status === 'annulee' ? 0 : Math.max(0, Number(f.total) - paye);
  const auto = computeInvoiceStatus(Number(f.total), paye, f.due_date, f.status);

  return (
    <div>
      <div className="card mb-3"><div className="card-body">
        <div className="d-flex gap-2 flex-wrap align-items-center">
          <h5 className="mb-0">{f.invoice_number}</h5>
          <StatusBadge status={f.status} />
          {auto !== f.status && f.status !== 'annulee' && (
            <button className="btn btn-sm btn-outline-primary" onClick={() => updateClientInvoiceStatus(f.id, auto).then(load).catch((e: Error) => setError(e.message))}>
              Recalculer statut → {auto}
            </button>
          )}
          <span className="ms-auto d-flex gap-2 no-print">
            <button className="btn btn-sm btn-outline-secondary" onClick={() => printClientInvoicePDF(f, paye, settings)}>PDF / Imprimer</button>
            {f.status !== 'annulee' && <button className="btn btn-sm btn-outline-warning" onClick={() => updateClientInvoiceStatus(f.id, 'annulee').then(load).catch((e: Error) => setError(e.message))}>Annuler</button>}
            <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirmDelete(true)}>Supprimer</button>
          </span>
        </div>
        <p className="mt-2 mb-1">Client : {(f.clients as { company_name?: string | null; name?: string } | undefined)?.company_name ?? (f.clients as { name?: string } | undefined)?.name} · Date : {formatDate(f.invoice_date)} · Échéance : {formatDate(f.due_date)}</p>
        <p className="mb-1">Désignation : {f.description ?? '—'}</p>
        <p className="mb-0"><strong>TTC : {formatCurrency(f.total, settings?.currency)} · Payé : {formatCurrency(paye, settings?.currency)} · Reste : {formatCurrency(reste, settings?.currency)}</strong></p>
        {f.notes && <p className="mt-2 mb-0">{f.notes}</p>}
      </div></div>

      <div className="row g-3">
        <div className="col-md-5">
          <form className="card" onSubmit={(e) => {
            e.preventDefault();
            addClientPayment({ ...pay, amount: Number(pay.amount), invoice_id: f.id, reference: pay.reference || null, notes: pay.notes || null })
              .then(() => { setPay({ payment_date: todayISO(), amount: 0, payment_method: 'espèces', reference: '', notes: '' }); load(); })
              .catch((er: Error) => setError(er.message));
          }}>
            <div className="card-body row g-2">
              <h6>Enregistrer un paiement</h6>
              <div className="col-6"><label className="form-label">Date</label><input className="form-control" type="date" value={pay.payment_date} onChange={(e) => setPay({ ...pay, payment_date: e.target.value })} required /></div>
              <div className="col-6"><label className="form-label">Montant</label><input className="form-control" type="number" min={0} step="0.01" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: Number(e.target.value) })} required /></div>
              <div className="col-6"><label className="form-label">Moyen</label>
                <select className="form-select" value={pay.payment_method} onChange={(e) => setPay({ ...pay, payment_method: e.target.value })}>
                  <option>espèces</option><option>virement</option><option>chèque</option><option>mobile money</option><option>autre</option>
                </select></div>
              <div className="col-6"><label className="form-label">Référence</label><input className="form-control" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></div>
              <div className="col-12"><button className="btn btn-primary btn-sm">Ajouter (Reste = TTC − paiements valides)</button></div>
            </div>
          </form>
        </div>
        <div className="col-md-7">
          <div className="card"><div className="card-body">
            <h6>Historique des paiements</h6>
            <table className="table table-sm mb-0">
              <thead><tr><th>Date</th><th>Montant</th><th>Moyen</th><th>Réf</th><th></th></tr></thead>
              <tbody>{payments.map((p) => (
                <tr key={p.id} className={p.cancelled_at ? 'table-secondary' : ''}>
                  <td>{formatDate(p.payment_date)}</td><td>{formatCurrency(p.amount, settings?.currency)}</td>
                  <td>{p.payment_method ?? '—'}</td><td>{p.reference ?? '—'}</td>
                  <td>{p.cancelled_at ? 'annulé' : <button className="btn btn-sm btn-outline-warning" onClick={() => cancelClientPayment(p.id).then(load).catch((e: Error) => setError(e.message))}>Annuler</button>}</td>
                </tr>))}
              </tbody>
            </table>
          </div></div>
        </div>
      </div>
      {confirmDelete && (
        <ConfirmDialog message="Supprimer cette facture et ses paiements ? (Le devis éventuel n'est jamais impacté — modules indépendants.)" onCancel={() => setConfirmDelete(false)}
          onConfirm={() => deleteClientInvoice(f.id).then(() => navigate('/client-invoices')).catch((e: Error) => setError(e.message))} />
      )}
    </div>
  );
}
