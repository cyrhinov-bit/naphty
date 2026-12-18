import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getQuote, setQuoteStatus, deleteQuote, duplicateQuote } from '../../services/quotes';
import { getSettings } from '../../services/settings';
import type { Quote, QuoteItem, Settings, QuoteStatus } from '../../types/database';
import { QUOTE_STATUSES } from '../../types/database';
import StatusBadge from '../../components/ui/StatusBadge';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { formatCurrency, formatDate } from '../../utils/format';
import { printQuotePDF } from '../../utils/pdf';
import { nextNumber } from '../../utils/invoice';
import { supabase } from '../../lib/supabase';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

export default function QuoteDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const load = () => {
    if (!id) return;
    getQuote(id).then(({ quote: q, items: it }) => { setQuote(q); setItems(it); setLoading(false); })
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  };
  useEffect(load, [id]);
  useEffect(() => { getSettings().then(setSettings).catch(() => {}); }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!quote) return <ErrorState message="Devis introuvable." />;

  return (
    <div>
      <div className="d-flex gap-2 mb-3 flex-wrap align-items-center no-print">
        <StatusBadge status={quote.status} />
        <select className="form-select form-select-sm w-auto" value={quote.status}
          onChange={(e) => setQuoteStatus(quote.id, e.target.value as QuoteStatus).then(load).catch((er: Error) => setError(er.message))}>
          {QUOTE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="ms-auto d-flex gap-2">
          <button className="btn btn-sm btn-outline-primary" onClick={() => window.print()}>Imprimer</button>
          <button className="btn btn-sm btn-primary" onClick={() => printQuotePDF(quote, items, settings)}>PDF (logo + signature)</button>
          <Link className="btn btn-sm btn-outline-primary" to={`/quotes/${quote.id}/edit`}>Modifier</Link>
          <button className="btn btn-sm btn-outline-secondary" onClick={() => {
            const year = new Date().getFullYear();
            supabase.from('quotes').select('quote_number').like('quote_number', `DEV-${year}-%`).then(({ data }) => {
              const n = nextNumber('DEV', year, ((data ?? []) as { quote_number: string }[]).map((r) => r.quote_number));
              duplicateQuote(quote.id, n).then((nid) => navigate(`/quotes/${nid}`)).catch((e: Error) => setError(e.message));
            });
          }}>Dupliquer</button>
          <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirm(true)}>Supprimer</button>
        </span>
      </div>
      <div className="card"><div className="card-body">
        <h4>{quote.quote_number} — {quote.clients?.company_name ?? quote.clients?.name}</h4>
        <p className="text-muted">Date : {formatDate(quote.quote_date)} · Validité : {formatDate(quote.valid_until)}</p>
        <table className="table"><thead><tr><th>Désignation</th><th>Qté</th><th>PU</th><th>Remise</th><th>Total</th></tr></thead>
          <tbody>{items.map((it) => (
            <tr key={it.id}><td>{it.description}</td><td>{it.quantity}</td><td>{formatCurrency(it.unit_price, settings?.currency)}</td><td>{formatCurrency(it.discount, settings?.currency)}</td><td>{formatCurrency(it.total, settings?.currency)}</td></tr>))}
          </tbody></table>
        <div className="text-end">
          <div>HT : {formatCurrency(quote.subtotal, settings?.currency)}</div>
          <div>TVA : {formatCurrency(quote.tax, settings?.currency)}</div>
          <h5>TTC : {formatCurrency(quote.total, settings?.currency)}</h5>
        </div>
        {quote.payment_terms && <p className="mt-2">Conditions : {quote.payment_terms}</p>}
        {quote.notes && <p className="mt-1"><em>{quote.notes}</em></p>}
        <p className="small text-muted mt-3">Accepter ce devis ne génère aucune facture (modules indépendants).</p>
      </div></div>
      {confirm && (
        <ConfirmDialog message={`Supprimer ${quote.quote_number} ? Aucune facture ne sera impactée.`} onCancel={() => setConfirm(false)}
          onConfirm={() => deleteQuote(quote.id).then(() => navigate('/quotes')).catch((e: Error) => setError(e.message))} />
      )}
    </div>
  );
}
