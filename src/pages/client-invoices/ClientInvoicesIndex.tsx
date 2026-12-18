import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { availableClientYears, listClientInvoices } from '../../services/invoices';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { formatCurrency } from '../../utils/format';
import KpiCard from '../../components/ui/KpiCard';

export default function ClientInvoicesIndex() {
  const [years, setYears] = useState<number[]>([]);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listClientInvoices>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([availableClientYears(), listClientInvoices()])
      .then(([y, r]) => { setYears(y); setRows(r); })
      .catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  const facture = rows.filter((r) => r.status !== 'annulee').reduce((s, r) => s + Number(r.total), 0);
  const paye = rows.filter((r) => r.status !== 'annulee').reduce((s, r) => s + r.total_paye, 0);

  return (
    <div>
      <div className="d-flex justify-content-end mb-3 no-print"><Link className="btn btn-primary" to="/client-invoices/new">+ Facture (sans devis possible)</Link></div>
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label="Factures" value={String(rows.length)} /></div>
        <div className="col-md-3"><KpiCard label="Facturé" value={formatCurrency(facture)} /></div>
        <div className="col-md-3"><KpiCard label="Encaissé" value={formatCurrency(paye)} accent="logic-kpi-ok" /></div>
        <div className="col-md-3"><KpiCard label="Reste à recevoir" value={formatCurrency(Math.max(0, facture - paye))} accent="logic-kpi-warn" /></div>
      </div>
      <div className="card"><div className="card-body d-flex gap-2 flex-wrap">
        {years.map((y) => <Link key={y} className="btn btn-outline-primary" to={`/client-invoices/year/${y}`}>{y}</Link>)}
      </div></div>
    </div>
  );
}
