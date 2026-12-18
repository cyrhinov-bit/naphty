import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { createClientInvoice } from '../../services/invoices';
import { getSettings } from '../../services/settings';
import { nextNumber } from '../../utils/invoice';
import { todayISO } from '../../utils/format';
import { ErrorState } from '../../components/ui/States';

export default function ClientInvoiceForm() {
  const navigate = useNavigate();
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState({ client_id: '', invoice_number: '', invoice_date: todayISO(), due_date: '', description: '', subtotal: 0, tax: 0, notes: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();

  useEffect(() => {
    supabase.from('clients').select('id,name').order('name').then(({ data }) => setClients((data ?? []) as typeof clients));
    supabase.from('client_invoices').select('invoice_number').like('invoice_number', `FAC-${year}-%`).then(({ data }) => {
      setF((x) => ({ ...x, invoice_number: nextNumber('FAC', year, ((data ?? []) as { invoice_number: string }[]).map((r) => r.invoice_number)) }));
    });
    getSettings().then((s) => { if (s) setF((x) => ({ ...x, tax: 0 })); }).catch(() => {});
  }, []);

  const total = Number(f.subtotal) + Number(f.tax);

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (!f.client_id) { setError('Client obligatoire.'); return; }
      if (total <= 0) { setError('Montant TTC invalide.'); return; }
      setBusy(true);
      createClientInvoice({ ...f, due_date: f.due_date || null, description: f.description || null, notes: f.notes || null, subtotal: Number(f.subtotal), tax: Number(f.tax), total })
        .then(() => navigate('/client-invoices')).catch((er: Error) => { setError(er.message); setBusy(false); });
    }}>
      <div className="card-body row g-3">
        {error && <div className="col-12"><ErrorState message={error} /></div>}
        <div className="alert alert-info">Facture créée <strong>sans devis</strong> — les deux modules sont indépendants (aucune colonne quote_id).</div>
        <div className="col-md-4"><label className="form-label">Client *</label>
          <select className="form-select" value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })} required>
            <option value="">— Choisir —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        <div className="col-md-3"><label className="form-label">Numéro (FAC-AAAA-NNNN)</label><input className="form-control" value={f.invoice_number} onChange={(e) => setF({ ...f, invoice_number: e.target.value })} required /></div>
        <div className="col-md-2"><label className="form-label">Émission</label><input className="form-control" type="date" value={f.invoice_date} onChange={(e) => setF({ ...f, invoice_date: e.target.value })} required /></div>
        <div className="col-md-3"><label className="form-label">Échéance</label><input className="form-control" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></div>
        <div className="col-12"><label className="form-label">Désignation</label><input className="form-control" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="col-md-4"><label className="form-label">Montant HT</label><input className="form-control" type="number" min={0} step="0.01" value={f.subtotal} onChange={(e) => setF({ ...f, subtotal: Number(e.target.value) })} /></div>
        <div className="col-md-4"><label className="form-label">TVA</label><input className="form-control" type="number" min={0} step="0.01" value={f.tax} onChange={(e) => setF({ ...f, tax: Number(e.target.value) })} /></div>
        <div className="col-md-4 d-flex align-items-end"><strong>TTC : {total.toLocaleString('fr-FR')}</strong></div>
        <div className="col-12"><label className="form-label">Notes</label><textarea className="form-control" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
        <div className="col-12"><button className="btn btn-primary" disabled={busy}>{busy ? 'Création…' : 'Créer la facture'}</button></div>
      </div>
    </form>
  );
}
