import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { getClient } from '../../services/clients';
import type { Client } from '../../types/database';
import { LoadingState, ErrorState } from '../../components/ui/States';
import KpiCard from '../../components/ui/KpiCard';
import { formatCurrency } from '../../utils/format';

export default function ClientDetail() {
  const { id } = useParams();
  const [client, setClient] = useState<Client | null>(null);
  const [stats, setStats] = useState({ devis: 0, factures: 0, facture: 0, paye: 0 });
  const [devis, setDevis] = useState<{ id: string; quote_number: string; total: number; status: string }[]>([]);
  const [factures, setFactures] = useState<{ id: string; invoice_number: string; total: number; status: string }[]>([]);
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const c = await getClient(id);
        setClient(c);
        const [q, f, d] = await Promise.all([
          supabase.from('quotes').select('id,quote_number,total,status').eq('client_id', id),
          supabase.from('client_invoices').select('id,invoice_number,total,status').eq('client_id', id),
          supabase.from('documents').select('id,name').eq('client_id', id),
        ]);
        if (q.error) throw new Error(q.error.message);
        if (f.error) throw new Error(f.error.message);
        const invs = (f.data ?? []) as { id: string; invoice_number: string; total: number; status: string }[];
        let paye = 0;
        if (invs.length) {
          const { data: pays } = await supabase.from('client_invoice_payments').select('amount,invoice_id').in('invoice_id', invs.map((i) => i.id)).is('cancelled_at', null);
          paye = ((pays ?? []) as { amount: number }[]).reduce((s, r) => s + Number(r.amount), 0);
        }
        const valides = invs.filter((x) => x.status !== 'annulee');
        const facture = valides.reduce((s, r) => s + Number(r.total), 0);
        setDevis((q.data ?? []) as typeof devis);
        setFactures(invs);
        setDocs((d.data ?? []) as typeof docs);
        setStats({ devis: (q.data ?? []).length, factures: invs.length, facture, paye });
      } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!client) return <ErrorState message="Client introuvable." />;

  return (
    <div>
      <div className="card mb-3"><div className="card-body">
        <h4>{client.name} {client.company_name && <small className="text-muted">— {client.company_name}</small>}</h4>
        <p className="mb-1">Tél {client.phone ?? '—'} · WhatsApp {client.whatsapp ?? '—'} · {client.email ?? '—'} · {[client.address, client.city, client.country].filter(Boolean).join(', ') || '—'}</p>
        {client.notes && <p className="mb-1">{client.notes}</p>}
        <Link className="btn btn-sm btn-outline-primary" to={`/clients/${client.id}/edit`}>Modifier</Link>
      </div></div>
      <div className="row g-3 mb-3">
        <div className="col-md-3"><KpiCard label="Devis" value={String(stats.devis)} /></div>
        <div className="col-md-3"><KpiCard label="Factures" value={String(stats.factures)} /></div>
        <div className="col-md-3"><KpiCard label="Total facturé" value={stats.facture} /></div>
        <div className="col-md-3"><KpiCard label="Reste à recevoir" value={Math.max(0, stats.facture - stats.paye)} accent="logic-kpi-warn" /></div>
      </div>
      <div className="row g-3">
        <div className="col-md-4"><div className="card"><div className="card-body">
          <h6>Devis ({devis.length})</h6>
          {devis.length === 0 ? <p className="text-muted">Aucun devis.</p> : devis.map((d) => (
            <div key={d.id} className="d-flex justify-content-between border-bottom py-1">
              <Link to={`/quotes/${d.id}`}>{d.quote_number}</Link>
              <span>{formatCurrency(d.total)} · {d.status}</span>
            </div>))}
        </div></div></div>
        <div className="col-md-4"><div className="card"><div className="card-body">
          <h6>Factures ({factures.length}) — indépendantes des devis</h6>
          {factures.length === 0 ? <p className="text-muted">Aucune facture.</p> : factures.map((f) => (
            <div key={f.id} className="d-flex justify-content-between border-bottom py-1">
              <Link to={`/client-invoices/${f.id}`}>{f.invoice_number}</Link>
              <span>{formatCurrency(f.total)} · {f.status}</span>
            </div>))}
        </div></div></div>
        <div className="col-md-4"><div className="card"><div className="card-body">
          <h6>Documents ({docs.length})</h6>
          {docs.length === 0 ? <p className="text-muted">Aucun document associé.</p> : docs.map((d) => (
            <div key={d.id} className="border-bottom py-1"><Link to={`/documents/${d.id}`}>{d.name}</Link></div>))}
        </div></div></div>
      </div>
      <p className="text-muted mt-3">Encaissé : {formatCurrency(stats.paye)} · Total facturé : {formatCurrency(stats.facture)}</p>
    </div>
  );
}
