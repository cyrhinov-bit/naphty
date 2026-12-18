import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listQuotes, deleteQuote, setQuoteStatus } from '../../services/quotes';
import type { Quote } from '../../types/database';
import StatusBadge from '../../components/ui/StatusBadge';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/States';
import { formatCurrency, formatDate } from '../../utils/format';
import { QUOTE_STATUSES } from '../../types/database';

const LABELS: Record<string, string> = { brouillon: 'Brouillon', envoye: 'Envoyé', accepte: 'Accepté', refuse: 'Refusé', expire: 'Expiré', annule: 'Annulé' };

export default function QuotesList() {
  const [rows, setRows] = useState<Quote[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    listQuotes({ search, status })
      .then(setRows).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [search, status]);

  return (
    <div>
      <div className="d-flex gap-2 mb-3 flex-wrap">
        <input className="form-control" style={{ maxWidth: 300 }} placeholder="N°, client, période…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="form-select" style={{ maxWidth: 200 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous statuts</option>
          {QUOTE_STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}
        </select>
        <Link className="btn btn-primary ms-auto" to="/quotes/new">+ Nouveau devis</Link>
      </div>
      {loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={load} /> : rows.length === 0 ? (
        <EmptyState message="Aucun devis. Base vide : créez votre premier devis." />
      ) : (
        <div className="table-responsive card"><table className="table table-hover mb-0">
          <thead><tr><th>Numéro</th><th>Client</th><th>Date</th><th>Total TTC</th><th>Statut</th><th></th></tr></thead>
          <tbody>{rows.map((q) => (
            <tr key={q.id}>
              <td><Link to={`/quotes/${q.id}`}>{q.quote_number}</Link></td>
              <td>{q.clients?.company_name ?? q.clients?.name ?? '—'}</td>
              <td>{formatDate(q.quote_date)}</td>
              <td>{formatCurrency(q.total)}</td>
              <td><StatusBadge status={q.status} /></td>
              <td className="text-end">
                <select className="form-select form-select-sm d-inline w-auto me-1" value={q.status}
                  onChange={(e) => void setQuoteStatus(q.id, e.target.value as Quote['status']).then(load)}>
                  {QUOTE_STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}
                </select>
                <button className="btn btn-sm btn-outline-danger" onClick={() => {
                  if (confirm(`Supprimer ${q.quote_number} ? (les factures restent intactes — indépendance absolue)`)) void deleteQuote(q.id).then(load);
                }}>Suppr.</button>
              </td>
            </tr>))}
          </tbody>
        </table></div>
      )}
    </div>
  );
}
