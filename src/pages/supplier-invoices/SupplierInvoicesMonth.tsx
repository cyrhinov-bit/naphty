import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listSupplierInvoices } from '../../services/supplierInvoices';
import { MOIS_FR } from '../../types/database';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';
import { formatCurrency, formatDate } from '../../utils/format';
import StatusBadge from '../../components/ui/StatusBadge';
import KpiCard from '../../components/ui/KpiCard';
import DataTable from '../../components/tables/DataTable';

export default function SupplierInvoicesMonth() {
  const { year, month } = useParams();
  const y = Number(year); const m = Number(month);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listSupplierInvoices>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listSupplierInvoices(y, m).then(setRows).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [y, m]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  const valid = rows.filter((r) => r.status !== 'annulee');
  const total = valid.reduce((s, r) => s + Number(r.total), 0);
  const regle = valid.reduce((s, r) => s + r.total_regle, 0);

  return (
    <div>
      <div className="mb-3 d-flex gap-2 align-items-center">
        <Link className="btn btn-sm btn-outline-secondary" to={`/supplier-invoices/year/${y}`}>← {y}</Link>
        <h5 className="mb-0">{MOIS_FR[m - 1]} {y}</h5>
        <Link className="btn btn-sm btn-primary ms-auto" to="/supplier-invoices/new">+ Facture</Link>
      </div>
      <div className="row g-3 mb-3">
        <div className="col-md-4"><KpiCard label="Total TTC" value={formatCurrency(total)} /></div>
        <div className="col-md-4"><KpiCard label="Réglé" value={formatCurrency(regle)} accent="logic-kpi-ok" /></div>
        <div className="col-md-4"><KpiCard label="Reste à payer" value={formatCurrency(Math.max(0, total - regle))} accent="logic-kpi-warn" /></div>
      </div>
      {rows.length === 0 ? <EmptyState message="Aucune facture fournisseur ce mois-ci." /> : (
        <DataTable head={<><th>N° interne</th><th>N° fourn.</th><th>Fournisseur</th><th>Date</th><th>Échéance</th><th>Désignation</th><th>TTC</th><th>Réglé</th><th>Reste</th><th>Statut</th></>}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Link to={`/supplier-invoices/${r.id}`}>{r.internal_number}</Link></td>
              <td>{r.supplier_number ?? '—'}</td><td>{r.suppliers?.name}</td>
              <td>{formatDate(r.invoice_date)}</td><td>{formatDate(r.due_date)}</td>
              <td>{r.description ?? '—'}</td><td>{formatCurrency(r.total)}</td>
              <td>{formatCurrency(r.total_regle)}</td><td>{formatCurrency(r.reste)}</td>
              <td><StatusBadge status={r.status} /></td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}
