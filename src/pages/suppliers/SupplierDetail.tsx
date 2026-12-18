import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getSupplier } from '../../services/suppliers';
import { listSupplierInvoices } from '../../services/supplierInvoices';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { formatCurrency } from '../../utils/format';
import StatusBadge from '../../components/ui/StatusBadge';
import KpiCard from '../../components/ui/KpiCard';

export default function SupplierDetail() {
  const { id } = useParams();
  const [data, setData] = useState<Awaited<ReturnType<typeof getSupplier>> | null>(null);
  const [invoices, setInvoices] = useState<Awaited<ReturnType<typeof listSupplierInvoices>>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    getSupplier(id).then(setData).catch((e: Error) => setError(e.message));
    listSupplierInvoices().then((rows) => setInvoices(rows.filter((r) => r.supplier_id === id))).catch(() => {});
  }, [id]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState />;
  const { supplier: s } = data;

  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label="Total facturé" value={formatCurrency(data.totalFacture)} /></div>
        <div className="col-md-3"><KpiCard label="Total réglé" value={formatCurrency(data.totalRegle)} accent="logic-kpi-ok" /></div>
        <div className="col-md-3"><KpiCard label="Solde à payer" value={formatCurrency(data.solde)} accent="logic-kpi-warn" /></div>
        <div className="col-md-3"><KpiCard label="Factures" value={String(data.factures)} /></div>
      </div>
      <div className="card mb-3"><div className="card-body">
        <h5>{s.name}</h5>
        <p className="mb-1">{s.contact_name ?? ''} · {s.phone ?? ''} · {s.email ?? ''}</p>
        <p className="mb-1">{[s.address, s.city, s.country].filter(Boolean).join(', ')}</p>
        {s.tax_id && <p className="mb-1">N° fiscal : {s.tax_id}</p>}
        {s.notes && <p className="mb-0">{s.notes}</p>}
        <Link className="btn btn-sm btn-outline-secondary mt-2" to={`/suppliers/${s.id}/edit`}>Modifier</Link>
      </div></div>
      <h6>Historique des factures</h6>
      <div className="table-responsive card"><table className="table mb-0">
        <thead><tr><th>N° interne</th><th>N° fournisseur</th><th>Date</th><th>TTC</th><th>Réglé</th><th>Reste</th><th>Statut</th></tr></thead>
        <tbody>{invoices.map((f) => (
          <tr key={f.id}>
            <td><Link to={`/supplier-invoices/${f.id}`}>{f.internal_number}</Link></td>
            <td>{f.supplier_number ?? '—'}</td><td>{f.invoice_date}</td>
            <td>{formatCurrency(f.total)}</td><td>{formatCurrency(f.total_regle)}</td>
            <td>{formatCurrency(f.reste)}</td><td><StatusBadge status={f.status} /></td>
          </tr>))}
        </tbody>
      </table></div>
    </div>
  );
}
