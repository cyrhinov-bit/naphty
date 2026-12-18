import { useMemo, useRef, useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  addClientPayment, availableClientYears, createClientInvoiceFull, deleteClientInvoice,
  existingClientInvoiceNumbers, listClientInvoices, updateClientInvoiceStatus,
  type InvoiceWithPaid,
} from '../../services/invoices';
import { getSettings } from '../../services/settings';
import { listServices } from '../../services/servicesCatalog';
import type { Client, Service, Settings } from '../../types/database';
import { MOIS_FR } from '../../types/database';
import { LoadingState, ErrorState } from '../../components/ui/States';
import { computeInvoiceStatus, nextInvoiceNumber } from '../../utils/invoice';
import {
  autoCommissionOf, getInvoiceExtras, grossMarginOf, hinovMarginOf, removeInvoiceExtras, setInvoiceExtras,
} from '../../utils/invoiceExtras';
import { exportMonthExcel, parseInvoiceFile } from '../../utils/invoiceExcel';
import { InvoiceFormModal, InvoicePaymentModal } from './InvoiceModals';
import './ClientInvoicesRegistry.css';

/* ======================================================================
   Registre mensuel des factures clients (module factures clients).
   Route conservée : /client-invoices/month/:year/:month (vue Mois).
   En-tête + exercice + 12 onglets + 7 KPIs + vue annuelle repliable +
   filtres + tableau registre + modales (création/édition, encaissement)
   + relance WhatsApp + import/export Excel.

   ADAPTATIONS au module (schéma client_invoices, cf. 0001_init.sql) :
   - Statuts : a_payer/partiellement_payee/payee/en_retard/annulee
     (badges PAYÉ / PARTIEL / NON PAYÉ dérivés de reste/payé).
   - Coûts, primes, commercial, service/catégorie structurés : overlay
     local (utils/invoiceExtras.ts) — KPIs/colonnes marges lues en local,
     montants persistés (TTC/payé/reste) multi-postes via Supabase.
   - Pas de quote_id (indépendance absolue devis/factures) : aucun badge
     "Devis lié".
   - paymentTerms '30 jours' implicite (due_date = livraison + 30 j).
   - Numérotation registre FAC-AAAA-MM-XXXX (boucle 50 essais, UNIQUE SQL).
   - alert() au lieu de react-hot-toast, symboles natifs (pas de lucide),
     barres annuelles en divs pures (pas de lib graphique).
   ====================================================================== */

type StatusFilter = 'ALL' | 'PAID' | 'PARTIAL' | 'UNPAID';

const fmt = (n: number) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')}`;
const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
};
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

interface Enriched extends InvoiceWithPaid {
  clientLabel: string;
  commercial: string;
  service: string;
  category: string;
  cost: number;
  gross: number;
  commission: number;
  hinov: number;
  paid: number;
  remaining: number;
  lastPay: string;
}

export default function ClientInvoicesMonth() {
  const { year, month } = useParams();
  const y = Number(year) || new Date().getFullYear();
  const m = Number(month) || new Date().getMonth() + 1;
  const navigate = useNavigate();

  const [yearRows, setYearRows] = useState<InvoiceWithPaid[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [commercials, setCommercials] = useState<{ name: string; role: string }[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [numbers, setNumbers] = useState<string[]>([]);
  const [lastPayDates, setLastPayDates] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAnnual, setShowAnnual] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [serviceFilter, setServiceFilter] = useState('');
  const [commercialFilter, setCommercialFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editInvoice, setEditInvoice] = useState<InvoiceWithPaid | null>(null);
  const [payInvoice, setPayInvoice] = useState<InvoiceWithPaid | null>(null);
  const [importing, setImporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const currency = settings?.currency ?? 'FCFA';
  const taxRate = Number(settings?.tax_rate) || 0;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, ys, svc, st, nums] = await Promise.all([
        listClientInvoices(y),
        availableClientYears(),
        listServices({ activeOnly: true }).catch(() => [] as Service[]),
        getSettings().catch(() => null),
        existingClientInvoiceNumbers(y, m).catch(() => [] as string[]),
      ]);
      const { data: clData, error: clErr } = await supabase.from('clients').select('*').order('name');
      if (clErr) throw new Error(clErr.message);
      const { data: profData } = await supabase.from('profiles').select('full_name,role');
      setYearRows(rows);
      // Spec : sélecteur exercice [2024,2025,2026,2027] + années présentes en base.
      const base = [2024, 2025, 2026, 2027];
      const merged = [...new Set([...base, ...ys, y])].sort((a, b) => a - b);
      setYears(merged);
      setClients((clData ?? []) as Client[]);
      setCommercials(((profData ?? []) as { full_name: string | null; role: string }[])
        .filter((p) => p.full_name).map((p) => ({ name: p.full_name as string, role: p.role })));
      setServices(svc);
      setSettings(st);
      setNumbers(nums);
      const ids = rows.filter((r) => r.invoice_month === m).map((r) => r.id);
      if (ids.length) {
        const { data: pays } = await supabase.from('client_invoice_payments')
          .select('invoice_id,payment_date').is('cancelled_at', null).in('invoice_id', ids);
        const map: Record<string, string> = {};
        for (const p of ((pays ?? []) as { invoice_id: string; payment_date: string }[])) {
          if (!map[p.invoice_id] || p.payment_date > map[p.invoice_id]) map[p.invoice_id] = p.payment_date;
        }
        setLastPayDates(map);
      } else setLastPayDates({});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [y, m]);

  const enrich = (r: InvoiceWithPaid): Enriched => {
    const ex = getInvoiceExtras(r.id);
    const total = Number(r.total);
    const paid = r.total_paye;
    const remaining = r.status === 'annulee' ? 0 : r.reste;
    const gross = grossMarginOf(total, ex.costAmount);
    const commission = ex.commissionAmount;
    return {
      ...r,
      clientLabel: r.clients?.company_name || r.clients?.name || r.description || '—',
      commercial: ex.commercialName || '—',
      service: ex.serviceName || 'GÉNÉRAL',
      category: ex.category || '—',
      cost: ex.costAmount,
      gross,
      commission,
      hinov: hinovMarginOf(gross, commission),
      paid,
      remaining,
      lastPay: lastPayDates[r.id] ?? '',
    };
  };

  const monthRows = useMemo(() => yearRows.filter((r) => r.invoice_month === m).map(enrich),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [yearRows, lastPayDates]);
  const validMonth = useMemo(() => monthRows.filter((r) => r.status !== 'annulee'), [monthRows]);

  const serviceOptions = useMemo(() => [...new Set(monthRows.map((r) => r.service))].sort(), [monthRows]);
  const commercialOptions = useMemo(
    () => [...new Set(monthRows.map((r) => r.commercial).filter((c) => c !== '—'))].sort(), [monthRows]);

  const filtered = useMemo(() => monthRows.filter((r) => {
    if (statusFilter === 'PAID' && !(r.status !== 'annulee' && r.remaining === 0)) return false;
    if (statusFilter === 'PARTIAL' && !(r.remaining > 0 && r.paid > 0)) return false;
    if (statusFilter === 'UNPAID' && !(r.status !== 'annulee' && r.paid === 0)) return false;
    if (serviceFilter && r.service !== serviceFilter) return false;
    if (commercialFilter && r.commercial !== commercialFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${r.clientLabel} ${r.commercial} ${r.service} ${r.category} ${r.invoice_number}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }), [monthRows, statusFilter, serviceFilter, commercialFilter, search]);

  const validFiltered = useMemo(() => filtered.filter((r) => r.status !== 'annulee'), [filtered]);
  const sum = (rows: Enriched[], f: (r: Enriched) => number) => rows.reduce((s, r) => s + f(r), 0);
  const kTotal = sum(validFiltered, (r) => Number(r.total));
  const kCost = sum(validFiltered, (r) => r.cost);
  const kGross = sum(validFiltered, (r) => r.gross);
  const kComm = sum(validFiltered, (r) => r.commission);
  const kHinov = sum(validFiltered, (r) => r.hinov);
  const kPaid = sum(validFiltered, (r) => r.paid);
  const kRem = sum(validFiltered, (r) => r.remaining);

  // Vue annuelle (année filtrée, factures valides).
  const annual = useMemo(() => {
    const valid = yearRows.filter((r) => r.status !== 'annulee');
    const series = MOIS_FR.map((label, i) => {
      const rows = valid.filter((r) => r.invoice_month === i + 1);
      return {
        label: label.slice(0, 4),
        v1: rows.reduce((s, r) => s + Number(r.total), 0),
        v2: rows.reduce((s, r) => s + r.total_paye, 0),
      };
    });
    const enrichedAll = valid.map(enrich);
    const aTotal = sum(enrichedAll, (r) => Number(r.total));
    const aPaid = sum(enrichedAll, (r) => r.paid);
    const aGross = sum(enrichedAll, (r) => r.gross);
    return {
      series,
      facture: aTotal,
      encaisse: aPaid,
      reste: Math.max(0, aTotal - aPaid),
      marge: aGross,
      commissions: sum(enrichedAll, (r) => r.commission),
      hinov: sum(enrichedAll, (r) => r.hinov),
      moyenne: enrichedAll.length ? aTotal / enrichedAll.length : 0,
      count: enrichedAll.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearRows]);

  /* ------------------------------ actions ------------------------------ */

  const openCreate = () => { setEditInvoice(null); setFormOpen(true); };
  const openEdit = (r: InvoiceWithPaid) => { setEditInvoice(r); setFormOpen(true); };
  const afterFormSaved = (py: number, pm: number) => {
    setFormOpen(false);
    setEditInvoice(null);
    if (py === y && pm === m) void load();
    else navigate(`/client-invoices/month/${py}/${pm}`);
  };

  const removeInvoice = async (r: Enriched) => {
    if (!confirm(`Supprimer cette facture (${r.invoice_number}) et ses paiements ?`)) return;
    try {
      await deleteClientInvoice(r.id);
      removeInvoiceExtras(r.id);
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Suppression impossible.');
    }
  };

  const whatsapp = (r: Enriched) => {
    // Téléphone chargé via le SELECT étendu (services/invoices.ts) ; le type
    // ClientInvoice ne l'expose pas (cast local).
    const joinPhone = (r.clients as unknown as { phone?: string | null } | undefined)?.phone;
    const phone = joinPhone
      ?? clients.find((c) => (c.company_name || c.name) === r.clientLabel)?.phone ?? '';
    const clean = (phone || '').replace(/\D/g, '');
    if (!clean) { alert('Relance impossible : aucun téléphone pour ce client.'); return; }
    const msg = `Bonjour ${r.clientLabel}, suivi facture (${r.service} - ${r.category}), reste ${fmt(r.remaining)} ${currency}, livraison ${fmtDate(r.invoice_date)}. Merci de votre règlement. ${settings?.company_name ?? 'Naphty Service'}`;
    window.open(`https://wa.me/${clean}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const exportExcel = () => {
    exportMonthExcel(
      validFiltered.map((r) => ({
        client: r.clientLabel, commercial: r.commercial === '—' ? '' : r.commercial,
        delivery: fmtDate(r.invoice_date), payment: r.lastPay ? fmtDate(r.lastPay) : '',
        ex: { service: r.service, category: r.category === '—' ? '' : r.category, commercial: r.commercial === '—' ? '' : r.commercial, cost: r.cost, gross: r.gross, commission: r.commission, hinov: r.hinov, paid: r.paid, remaining: r.remaining },
        total: Number(r.total),
      })),
      { total: kTotal, cost: kCost, gross: kGross, commission: kComm, hinov: kHinov, paid: kPaid, remaining: kRem },
      `${MOIS_FR[m - 1]}`, y,
    );
  };

  const importExcel = async (file: File) => {
    setImporting(true);
    try {
      const parsed = await parseInvoiceFile(file, y, m);
      if (!parsed.length) { alert('Aucune ligne de facture détectée dans le fichier.'); return; }
      const used = new Set(numbers);
      let count = 0;
      for (const row of parsed) {
        const norm = row.clientName.toLowerCase();
        let client = clients.find((c) => (c.company_name || c.name || '').toLowerCase() === norm
          || c.name.toLowerCase() === norm);
        if (!client) {
          const { data, error } = await supabase.from('clients').insert({ name: row.clientName, type: 'entreprise' }).select('*').single();
          if (error) throw new Error(`Client « ${row.clientName} » : ${error.message}`);
          client = data as Client;
          setClients((prev) => [...prev, client as Client]);
        }
        const number = nextInvoiceNumber(row.periodYear, row.periodMonth, used);
        used.add(number);
        const due = addDays(row.deliveryDate, 30);
        const ht = Math.round(row.total / (1 + taxRate / 100));
        const paid = Math.min(row.paid, row.total);
        const gross = grossMarginOf(row.total, row.cost);
        const status = computeInvoiceStatus(row.total, paid, due, 'a_payer');
        const id = await createClientInvoiceFull({
          client_id: client.id, invoice_number: number, invoice_date: row.deliveryDate, due_date: due,
          description: `${row.serviceName}${row.category ? ` — ${row.category}` : ''}`,
          subtotal: ht, tax: row.total - ht, total: row.total, status,
        });
        if (paid > 0) {
          await addClientPayment({
            invoice_id: id, amount: paid, payment_date: row.paymentDate || row.deliveryDate,
            payment_method: 'autre', reference: null, notes: 'Import Excel',
          });
          await updateClientInvoiceStatus(id, computeInvoiceStatus(row.total, paid, due, 'a_payer'));
        }
        setInvoiceExtras(id, {
          costAmount: row.cost,
          commissionAmount: row.commercialName && gross > 0 ? autoCommissionOf(gross) : 0,
          commercialName: row.commercialName,
          serviceName: row.serviceName,
          category: row.category,
        });
        count += 1;
      }
      alert(`Import : ${count} facture(s) créée(s).`);
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Import impossible.');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  /** Jeu de démonstration (création réelle, confirmée) si Septembre 2026 vide. */
  const seedSeptember = async () => {
    if (!(y === 2026 && m === 9 && monthRows.length === 0)) return;
    if (!confirm('Charger 3 factures de démonstration (CORIS, MEDLOG, MEHI) en Septembre 2026 ?')) return;
    setSeeding(true);
    try {
      const demo = [
        { client: 'CORIS', total: 670000, cost: 502000, day: '2026-09-08' },
        { client: 'MEDLOG', total: 255000, cost: 180000, day: '2026-09-15' },
        { client: 'MEHI', total: 150000, cost: 75000, day: '2026-09-22' },
      ];
      const used = new Set(numbers);
      for (const d of demo) {
        const norm = d.client.toLowerCase();
        let client = clients.find((c) => (c.company_name || c.name || '').toLowerCase() === norm);
        if (!client) {
          const { data, error } = await supabase.from('clients').insert({ name: d.client, type: 'entreprise' }).select('*').single();
          if (error) throw new Error(error.message);
          client = data as Client;
        }
        const number = nextInvoiceNumber(2026, 9, used);
        used.add(number);
        const ht = Math.round(d.total / (1 + taxRate / 100));
        const id = await createClientInvoiceFull({
          client_id: client.id, invoice_number: number, invoice_date: d.day, due_date: addDays(d.day, 30),
          description: 'GÉNÉRAL', subtotal: ht, tax: d.total - ht, total: d.total, status: 'a_payer',
        });
        const gross = grossMarginOf(d.total, d.cost);
        setInvoiceExtras(id, { costAmount: d.cost, commissionAmount: 0, commercialName: '', serviceName: 'GÉNÉRAL', category: '' });
        void gross;
      }
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  const maxBar = Math.max(1, ...annual.series.map((s) => Math.max(s.v1, s.v2)));
  const payBadge = (r: Enriched) =>
    r.status === 'annulee' ? <span className="reg-badge grey">ANNULÉE</span>
      : r.remaining === 0 ? <span className="reg-badge green">PAYÉ</span>
        : r.paid > 0 ? <span className="reg-badge orange">PARTIEL</span>
          : <span className="reg-badge red">NON PAYÉ</span>;

  return (
    <div className="reg-page">
      {/* En-tête */}
      <div className="reg-header">
        <div>
          <h2 className="reg-title">🧾 Suivi des Factures Clients <span className="reg-badge blue">Registre Mensuel</span></h2>
          <p className="reg-subtitle">Suivi rentabilité, coûts, marges, primes et règlements par mois.</p>
        </div>
        <div className="reg-header-btns">
          <label className="btn btn-success btn-sm reg-upload">
            ⇪ {importing ? 'Import…' : 'Importer Excel'}
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void importExcel(f); }} />
          </label>
          <button className="btn btn-outline-secondary btn-sm" onClick={exportExcel}>⇩ Exporter Excel</button>
          <button className="btn btn-primary btn-sm" onClick={openCreate}>+ Ajouter une facture</button>
        </div>
      </div>

      {/* Exercice */}
      <div className="card mb-3"><div className="card-body d-flex gap-2 flex-wrap align-items-center">
        <strong>Exercice :</strong>
        {years.map((yy) => (
          <button key={yy} className={`btn btn-sm ${yy === y ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => navigate(`/client-invoices/month/${yy}/${m}`)}>{yy}</button>
        ))}
        <Link className="btn btn-sm btn-outline-secondary ms-auto" to={`/client-invoices/year/${y}`}>Vue annuelle détaillée</Link>
      </div></div>

      {y === 2026 && m === 9 && monthRows.length === 0 && (
        <div className="card mb-3"><div className="card-body">
          <button className="btn btn-sm btn-outline-primary" onClick={() => void seedSeptember()} disabled={seeding}>
            {seeding ? 'Chargement…' : 'Charger les données Septembre 2026 (démo)'}
          </button>
        </div></div>
      )}

      {/* Onglets mensuels */}
      <div className="reg-months">
        {MOIS_FR.map((label, i) => {
          const mm = i + 1;
          const n = yearRows.filter((r) => r.invoice_month === mm).length;
          return (
            <button key={mm} className={`reg-month${mm === m ? ' active' : ''}`}
              onClick={() => navigate(`/client-invoices/month/${y}/${mm}`)}>
              <span>{label.slice(0, 4)}</span>
              <span className="reg-month-count">{n === 0 ? '-' : n}</span>
            </button>
          );
        })}
      </div>

      {/* KPIs */}
      <div className="reg-kpis">
        <div className="reg-kpi" style={{ borderColor: '#1E293B' }}><span>Total à payer</span><strong>{fmt(kTotal)} {currency}</strong><small>{validFiltered.length} dossier(s)</small></div>
        <div className="reg-kpi" style={{ borderColor: '#D97706' }}><span>Montant utilisé</span><strong>{fmt(kCost)} {currency}</strong></div>
        <div className="reg-kpi" style={{ borderColor: '#10B981' }}><span>Marge brute</span><strong>{fmt(kGross)} {currency}</strong><small>{kTotal > 0 ? `${Math.round((kGross / kTotal) * 1000) / 10} %` : '—'}</small></div>
        <div className="reg-kpi" style={{ borderColor: '#8B5CF6' }}><span>Prime 10%</span><strong>{fmt(kComm)} {currency}</strong></div>
        <div className="reg-kpi" style={{ borderColor: '#0284C7' }}><span>Marge nette</span><strong>{fmt(kHinov)} {currency}</strong></div>
        <div className="reg-kpi" style={{ borderColor: '#0D9488' }}><span>Total payé</span><strong>{fmt(kPaid)} {currency}</strong><small>{kTotal > 0 ? `Recouvrement ${Math.round((kPaid / kTotal) * 1000) / 10} %` : '—'}</small></div>
        <div className="reg-kpi" style={{ borderColor: '#E11D48' }}><span>Reste à payer</span><strong>{fmt(kRem)} {currency}</strong></div>
      </div>

      {/* Vue annuelle repliable */}
      <div className="card mb-3">
        <button className="btn btn-link text-decoration-none w-100 text-start" onClick={() => setShowAnnual((s) => !s)}>
          {showAnnual ? '▾' : '▸'} Vue annuelle {y} (repliable)
        </button>
        {showAnnual && (
          <div className="card-body">
            <div className="reg-annual">
              <div><span>Facturé</span><strong>{fmt(annual.facture)}</strong></div>
              <div><span>Encaissé {annual.facture > 0 ? `${Math.round((annual.encaisse / annual.facture) * 1000) / 10} %` : ''}</span><strong>{fmt(annual.encaisse)}</strong></div>
              <div><span>Reste</span><strong>{fmt(annual.reste)}</strong></div>
              <div><span>Marge {annual.facture > 0 ? `${Math.round((annual.marge / annual.facture) * 1000) / 10} %` : ''}</span><strong>{fmt(annual.marge)}</strong></div>
              <div><span>Commissions</span><strong>{fmt(annual.commissions)}</strong></div>
              <div><span>Marge nette</span><strong>{fmt(annual.hinov)}</strong></div>
              <div><span>Moyenne/dossier</span><strong>{fmt(annual.moyenne)}</strong></div>
            </div>
            <div className="reg-bars">
              {annual.series.map((s) => (
                <div key={s.label} className="reg-bar-col">
                  <div className="reg-bar-pair">
                    <div className="reg-bar" style={{ height: `${Math.max(2, (s.v1 / maxBar) * 100)}%`, background: '#0284C7' }} title={`Facturé : ${fmt(s.v1)}`} />
                    <div className="reg-bar" style={{ height: `${Math.max(2, (s.v2 / maxBar) * 100)}%`, background: '#0D9488' }} title={`Encaissé : ${fmt(s.v2)}`} />
                  </div>
                  <small>{s.label}</small>
                </div>
              ))}
            </div>
            <div className="reg-legend"><span><i style={{ background: '#0284C7' }} />Facturé</span><span><i style={{ background: '#0D9488' }} />Encaissé</span></div>
          </div>
        )}
      </div>

      {/* Filtres */}
      <div className="card mb-3"><div className="card-body row g-2">
        <div className="col-md-5">
          <input className="form-control" placeholder="Recherche client, commercial, service, catégorie, numéro…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="col-md-2">
          <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
            <option value="ALL">Tous statuts</option>
            <option value="PAID">Payées</option>
            <option value="PARTIAL">Partielles</option>
            <option value="UNPAID">Non payées</option>
          </select>
        </div>
        <div className="col-md-2">
          <select className="form-select" value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
            <option value="">Tous services</option>
            {serviceOptions.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="col-md-3">
          <select className="form-select" value={commercialFilter} onChange={(e) => setCommercialFilter(e.target.value)}>
            <option value="">Tous commerciaux</option>
            {commercialOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div></div>

      {/* Registre */}
      <div className="card reg-card">
        <div className="card-body">
          <h5 className="mb-1">Registre : {MOIS_FR[m - 1]} {y} <span className="reg-badge blue">{filtered.length} dossier(s)</span></h5>
          <p className="reg-period">PÉRIODE D’EXERCICE {y}</p>
          {filtered.length === 0 ? (
            <div className="reg-empty"><div className="reg-empty-icon">🧾</div>
              <p>Aucune facture pour cette période. Cliquez sur « + Ajouter une facture » ou « Importer Excel ».</p></div>
          ) : (
            <div className="table-responsive"><table className="table reg-table">
              <thead><tr>
                <th>Client / Affaires</th><th>Commercial</th><th>Date livr.</th><th>Date paiem.</th>
                <th>Service</th><th>Catégorie</th><th>Total à payer</th><th>Montant utilisé</th>
                <th>Marge brute</th><th>Prime 10%</th><th>Marge nette</th><th>Total payé</th>
                <th>Reste à payer</th><th>Actions</th>
              </tr></thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/client-invoices/${r.id}`}>{r.clientLabel}</Link>
                      <div className="reg-sub">{r.invoice_number}</div>
                      <div>{payBadge(r)}</div>
                    </td>
                    <td>{r.commercial}</td>
                    <td className="font-monospace">{fmtDate(r.invoice_date)}</td>
                    <td className="font-monospace">{r.lastPay ? fmtDate(r.lastPay) : '—'}</td>
                    <td><span className="reg-badge blue">{r.service}</span></td>
                    <td>{r.category}</td>
                    <td className="font-monospace text-end">{fmt(Number(r.total))}</td>
                    <td className="font-monospace text-end reg-cost">{fmt(r.cost)}</td>
                    <td className="font-monospace text-end reg-gross">{fmt(r.gross)}</td>
                    <td className="font-monospace text-end reg-comm">{fmt(r.commission)}</td>
                    <td className="font-monospace text-end reg-hinov">{fmt(r.hinov)}</td>
                    <td className="font-monospace text-end reg-paid">{fmt(r.paid)}</td>
                    <td className="font-monospace text-end reg-rem">{fmt(r.remaining)}</td>
                    <td>
                      <div className="reg-actions">
                        {r.remaining > 0 && r.status !== 'annulee' && (
                          <button className="btn btn-sm btn-outline-success" title="Encaisser" onClick={() => setPayInvoice(r)}>💳</button>
                        )}
                        <button className="btn btn-sm btn-outline-success" title="Relance WhatsApp" onClick={() => whatsapp(r)}>✆</button>
                        <button className="btn btn-sm btn-outline-primary" title="Modifier" onClick={() => openEdit(r)}>✎</button>
                        <button className="btn btn-sm btn-outline-danger" title="Supprimer" onClick={() => void removeInvoice(r)}>🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr>
                <td colSpan={6}>TOTAL DU MOIS</td>
                <td className="text-end">{fmt(kTotal)}</td>
                <td className="text-end">{fmt(kCost)}</td>
                <td className="text-end">{fmt(kGross)}</td>
                <td className="text-end">{fmt(kComm)}</td>
                <td className="text-end">{fmt(kHinov)}</td>
                <td className="text-end">{fmt(kPaid)}</td>
                <td className="text-end">{fmt(kRem)}</td>
                <td></td>
              </tr></tfoot>
            </table></div>
          )}
        </div>
      </div>

      {formOpen && (
        <InvoiceFormModal
          invoice={editInvoice} clients={clients} commercials={commercials} services={services}
          taxRate={taxRate} currency={currency} defaultYear={y} defaultMonth={m}
          existingNumbers={[...numbers, ...yearRows.filter((r) => r.id !== editInvoice?.id).map((r) => r.invoice_number)]}
          onClose={() => { setFormOpen(false); setEditInvoice(null); }}
          onSaved={afterFormSaved}
        />
      )}
      {payInvoice && (
        <InvoicePaymentModal
          invoice={payInvoice} paid={payInvoice.total_paye} remaining={payInvoice.reste}
          clientLabel={payInvoice.clients?.company_name || payInvoice.clients?.name || payInvoice.invoice_number}
          currency={currency}
          onClose={() => setPayInvoice(null)}
          onSaved={() => { setPayInvoice(null); void load(); }}
        />
      )}
      <p className="small text-muted mt-2 no-print">
        Montants en {currency} · Échéance = livraison + 30 jours · Statuts recalculés depuis les paiements valides.
      </p>
    </div>
  );
}
