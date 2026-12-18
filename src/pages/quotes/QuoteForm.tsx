import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { createQuote } from '../../services/quotes';
import { listServices } from '../../services/servicesCatalog';
import type { Service } from '../../types/database';
import { nextNumber } from '../../utils/invoice';
import { todayISO } from '../../utils/format';
import { ErrorState } from '../../components/ui/States';

interface Line { service_id: string | null; description: string; quantity: number; unit: string; unit_price: number; discount: number; }

export default function QuoteForm() {
  const navigate = useNavigate();
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [catalog, setCatalog] = useState<Service[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();
  const [header, setHeader] = useState({ client_id: '', quote_number: '', quote_date: todayISO(), valid_until: '', payment_terms: '', notes: '' });
  const [items, setItems] = useState<Line[]>([{ service_id: null, description: '', quantity: 1, unit: 'forfait', unit_price: 0, discount: 0 }]);
  const [taxRate, setTaxRate] = useState(18);

  useEffect(() => {
    supabase.from('clients').select('id,name').order('name').then(({ data }) => setClients((data ?? []) as typeof clients));
    supabase.from('quotes').select('quote_number').like('quote_number', `DEV-${year}-%`).then(({ data }) => {
      setHeader((h) => ({ ...h, quote_number: nextNumber('DEV', year, ((data ?? []) as { quote_number: string }[]).map((r) => r.quote_number)) }));
    });
    supabase.from('settings').select('tax_rate').limit(1).maybeSingle().then(({ data }) => {
      if (data && typeof (data as { tax_rate: number }).tax_rate === 'number') setTaxRate((data as { tax_rate: number }).tax_rate);
    });
    listServices({ activeOnly: true }).then(setCatalog).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickService = (i: number, sid: string) => {
    if (!sid) { setItems(items.map((x, j) => j === i ? { ...x, service_id: null } : x)); return; }
    const s = catalog.find((c) => c.id === sid);
    if (!s) return;
    // Instantané : on copie désignation/unité/tarif ; toute modification ultérieure du catalogue ne touchera pas ce devis.
    setItems(items.map((x, j) => j === i ? { ...x, service_id: s.id, description: s.name, unit: s.unit, unit_price: Number(s.unit_price) } : x));
  };

  const subtotal = items.reduce((s, it) => s + it.quantity * it.unit_price - it.discount, 0);
  const tax = (subtotal * taxRate) / 100;

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (!header.client_id) { setError('Client obligatoire.'); return; }
      if (!items.length || items.some((i) => !i.description.trim() || i.quantity <= 0 || i.unit_price < 0)) {
        setError('Lignes invalides : désignation, quantité > 0, prix ≥ 0.'); return;
      }
      setBusy(true);
      createQuote({ ...header, valid_until: header.valid_until || null }, items, taxRate)
        .then(() => navigate('/quotes')).catch((er: Error) => { setError(er.message); setBusy(false); });
    }}>
      <div className="card-body row g-3">
        {error && <div className="col-12"><ErrorState message={error} /></div>}
        <div className="col-md-4"><label className="form-label">Client *</label>
          <select className="form-select" value={header.client_id} onChange={(e) => setHeader({ ...header, client_id: e.target.value })} required>
            <option value="">— Choisir —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        <div className="col-md-3"><label className="form-label">Numéro (DEV-AAAA-NNNN)</label>
          <input className="form-control" value={header.quote_number} onChange={(e) => setHeader({ ...header, quote_number: e.target.value })} required /></div>
        <div className="col-md-2"><label className="form-label">Date</label>
          <input className="form-control" type="date" value={header.quote_date} onChange={(e) => setHeader({ ...header, quote_date: e.target.value })} required /></div>
        <div className="col-md-3"><label className="form-label">Validité</label>
          <input className="form-control" type="date" value={header.valid_until} onChange={(e) => setHeader({ ...header, valid_until: e.target.value })} /></div>
        <div className="col-12"><h6>Lignes (catalogue ou saisie libre)</h6>
          {items.map((it, i) => (
            <div key={i} className="row g-2 mb-2">
              <div className="col-md-3">
                <select className="form-select" value={it.service_id ?? ''} onChange={(e) => pickService(i, e.target.value)}>
                  <option value="">— Ligne libre / prestation —</option>
                  {catalog.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                </select>
              </div>
              <div className="col-md-3"><input className="form-control" placeholder="Désignation" value={it.description} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} /></div>
              <div className="col-3 col-md-1"><input className="form-control" type="number" min={1} step="any" placeholder="Qté" value={it.quantity} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, quantity: Number(e.target.value) } : x))} /></div>
              <div className="col-4 col-md-2"><input className="form-control" type="number" min={0} step="any" placeholder="PU" value={it.unit_price} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, unit_price: Number(e.target.value) } : x))} /></div>
              <div className="col-3 col-md-2"><input className="form-control" type="number" min={0} step="any" placeholder="Remise" value={it.discount} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, discount: Number(e.target.value) } : x))} /></div>
              <div className="col-2 col-md-1"><button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button></div>
            </div>))}
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setItems([...items, { service_id: null, description: '', quantity: 1, unit: 'forfait', unit_price: 0, discount: 0 }])}>+ Ligne</button>
        </div>
        <div className="col-md-3"><label className="form-label">TVA %</label>
          <input className="form-control" type="number" min={0} step="any" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} /></div>
        <div className="col-md-9 text-end align-self-end">
          <strong>HT : {subtotal.toLocaleString('fr-FR')} · TVA : {tax.toLocaleString('fr-FR')} · TTC : {(subtotal + tax).toLocaleString('fr-FR')}</strong>
        </div>
        <div className="col-12"><button className="btn btn-primary" disabled={busy}>{busy ? 'Création…' : 'Créer le devis'}</button></div>
      </div>
    </form>
  );
}
