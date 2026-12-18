import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listSupplierInvoices, availableSupplierYears } from '../../services/supplierInvoices';
import { MOIS_FR } from '../../types/database';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { formatCurrency } from '../../utils/format';
import KpiCard from '../../components/ui/KpiCard';
import YearMonthSelector from '../../components/ui/YearMonthSelector';

export default function SupplierInvoicesYear() {
  const { year } = useParams();
  const y = Number(year);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listSupplierInvoices>>>([]);
  const [years, setYears] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([listSupplierInvoices(y), availableSupplierYears()])
      .then(([r, ys]) => { setRows(r); setYears(ys); })
      .catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [y]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  const valid = rows.filter((r) => r.status !== 'annulee');
  const total = valid.reduce((s, r) => s + Number(r.total), 0);
  const regle = valid.reduce((s, r) => s + r.total_regle, 0);
  const byMonth = MOIS_FR.map((label, i) => {
    const m = valid.filter((r) => r.invoice_month === i + 1);
    return { label, month: i + 1, n: m.length, total: m.reduce((s, r) => s + Number(r.total), 0), regle: m.reduce((s, r) => s + r.total_regle, 0) };
  });

  return (
    <div>
      <YearMonthSelector years={years} year={y} base="supplier-invoices" />
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label={`Factures ${y}`} value={String(rows.length)} /></div>
        <div className="col-md-3"><KpiCard label="Total reçu" value={formatCurrency(total)} /></div>
        <div className="col-md-3"><KpiCard label="Réglé" value={formatCurrency(regle)} /></div>
        <div className="col-md-3"><KpiCard label="Reste" value={formatCurrency(Math.max(0, total - regle))} /></div>
      </div>
      <div className="table-responsive card"><table className="table table-hover mb-0">
        <thead><tr><th>Mois</th><th className="text-end">Nombre</th><th className="text-end">Total</th><th className="text-end">Réglé</th><th className="text-end">Reste</th><th></th></tr></thead>
        <tbody>{byMonth.map((m) => (
          <tr key={m.month}>
            <td>{m.label}</td><td className="text-end">{m.n}</td>
            <td className="text-end">{formatCurrency(m.total)}</td><td className="text-end">{formatCurrency(m.regle)}</td>
            <td className="text-end">{formatCurrency(Math.max(0, m.total - m.regle))}</td>
            <td><Link className="btn btn-sm btn-outline-primary" to={`/supplier-invoices/month/${y}/${m.month}`}>Ouvrir</Link></td>
          </tr>))}
        </tbody>
      </table></div>
    </div>
  );
}
