import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listInvoices } from '../../services/invoices';
import { MOIS_FR } from '../../types/database';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { formatCurrency } from '../../utils/format';
import KpiCard from '../../components/ui/KpiCard';

export default function InvoicesYear() {
  const { year } = useParams();
  const y = Number(year);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listInvoices>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listInvoices(y).then(setRows).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [y]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  const facture = rows.reduce((s, r) => s + Number(r.total), 0);
  const paye = rows.reduce((s, r) => s + r.total_paye, 0);
  const byMonth = MOIS_FR.map((label, i) => {
    const m = rows.filter((r) => r.invoice_month === i + 1);
    return {
      label, month: i + 1,
      n: m.length,
      facture: m.reduce((s, r) => s + Number(r.total), 0),
      paye: m.reduce((s, r) => s + r.total_paye, 0),
    };
  });

  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label={`Factures ${y}`} value={String(rows.length)} /></div>
        <div className="col-md-3"><KpiCard label="Montant facturé" value={facture} /></div>
        <div className="col-md-3"><KpiCard label="Montant encaissé" value={paye} /></div>
        <div className="col-md-3"><KpiCard label="Reste" value={Math.max(0, facture - paye)} /></div>
      </div>
      <div className="table-responsive card"><table className="table table-hover mb-0">
        <thead><tr><th>Mois</th><th>Nombre</th><th>Facturé</th><th>Encaissé</th><th>Reste</th><th></th></tr></thead>
        <tbody>{byMonth.map((m) => (
          <tr key={m.month}>
            <td>{m.label}</td><td>{m.n}</td>
            <td>{formatCurrency(m.facture)}</td><td>{formatCurrency(m.paye)}</td>
            <td>{formatCurrency(Math.max(0, m.facture - m.paye))}</td>
            <td><Link className="btn btn-sm btn-outline-primary" to={`/invoices/month/${y}/${m.month}`}>Ouvrir</Link></td>
          </tr>))}
        </tbody>
      </table></div>
    </div>
  );
}
