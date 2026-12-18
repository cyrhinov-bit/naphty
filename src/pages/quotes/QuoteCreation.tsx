import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../app/providers/AuthProvider';
import { getQuote, createQuoteFull, updateQuoteFull } from '../../services/quotes';
import { listServices } from '../../services/servicesCatalog';
import { getSettings } from '../../services/settings';
import type { Client, Quote, QuoteItem, Service, Settings } from '../../types/database';
import { todayISO } from '../../utils/format';
import { generateQuotePdf, saveQuotePdf, type QuotePdfOptions, type QuoteVisualStyle } from '../../utils/pdf';
import './QuoteCreation.css';

/* ======================================================================
   QuoteCreation — création / édition de devis (module devis Naphty Service).
   Sections : 1 Infos générales · 2 Dates & validité · 3 Prestations &
   services · 4 Remise globale · 5 Règlement & conditions · 6 Signataire
   & design · 7 Totaux · 8 Actions.

   ADAPTATIONS au module devis (schéma : quotes / quote_items / clients /
   services / settings — PAS de tables affaires, PAS de colonnes
   commercialId / serviceId-utilisateur / costPrice / subject / signataire) :
   - Numérotation DEV-AAAA-NNNN (convention du module, contrainte UNIQUE
     existante) au lieu de DV-. Unicité serveur garantie par la contrainte
     UNIQUE sur quotes.quote_number + compteur atomique
     next_document_number() ; la boucle anti-collision front n'est qu'un
     confort (conflit multi-poste → erreur UNIQUE rattrapée → régénération).
   - Service* d'en-tête → filtre catégorie du catalogue (non persisté).
     ADMIN/SuperAdmin (rôle ADMIN) voit tout le catalogue ; USER le
     catalogue actif. Pas de commercialId sur clients : tous visibles.
   - Affaire : pas de table affaires → champ désactivé (réserve d'évolution).
   - Objet/Titre : pas de colonne subject → persisté en 1re ligne de notes
     ("Objet : …"), relu à l'édition et repris dans le PDF.
   - Coûts/marges : pas de colonne coût → 100 % locaux (écran + brouillon),
     jamais persistés, jamais dans le PDF.
   - Signataire / style / couleur : métadonnées PDF uniquement (écran +
     brouillon), jamais persistées.
   - Statut création = 'brouillon' (cycle de vie brouillon→envoyé→accepté
     du module) ; en édition le statut d'origine est conservé.
   - Total = net - remise + TVA(settings.tax_rate) (module TVA) ; la remise
     globale % est convertie en montant (quotes.discount).
   ====================================================================== */

const COMMON_UNITS = ['Forfait', 'Heure', 'Jour', 'Mois', 'Session', 'Unité', 'Lot', 'Page', 'Projet', 'Prestation'];

const COMMON_PAYMENT_TERMS = [
  'Paiement comptant',
  '50% à la commande, solde à la livraison',
  '50% à la commande, 50% à la livraison',
  '30% à la commande, solde à 30 jours',
  'Paiement à 30 jours',
  'Paiement à 60 jours',
  'Virement bancaire à réception',
];

const VALIDITY_PRESETS = [15, 30, 60, 90];
const DEFAULT_VALIDITY = 30; // settings ne porte pas de defaultValidity → 30 j.
const DEFAULT_ACCENT = '#009688';

interface Line {
  key: string;
  serviceId: string | null;
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discountRate: number; // %
  total: number; // net ligne
  costPrice: number; // INTERNE écran/brouillon uniquement (jamais persisté, jamais PDF)
}

interface Draft {
  clientId: string;
  category: string;
  subject: string;
  quoteNumber: string;
  quoteDate: string;
  validUntil: string;
  validityDays: number;
  globalDiscountRate: number;
  paymentTerms: string;
  notes: string;
  signerName: string;
  signerRole: string;
  visualStyle: QuoteVisualStyle;
  accentColor: string;
  lines: Line[];
}

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const emptyLine = (): Line => ({
  key: uid(), serviceId: null, description: '', qty: 1, unit: 'Forfait',
  unitPrice: 0, discountRate: 0, total: 0, costPrice: 0,
});

/** Total net ligne : q*pu - arrondi(q*pu*remise/100), entrées bornées. */
function computeLineTotal(qty: number, unitPrice: number, discountRate: number): number {
  const q = Math.max(0, Number(qty) || 0);
  const p = Math.max(0, Number(unitPrice) || 0);
  const r = Math.min(100, Math.max(0, Number(discountRate) || 0));
  return q * p - Math.round((q * p * r) / 100);
}

function computeValidUntil(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + (Number(days) || 0));
  return d.toISOString().slice(0, 10);
}

/** DEV-AAAA-NNNN : max seq année + 1, boucle anti-collision sur l'existant. */
function buildNextNumber(year: number, existing: Set<string>): string {
  let max = 0;
  for (const n of existing) {
    const m = n.match(new RegExp(`^DEV-${year}-(\\d+)$`));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  let seq = max + 1;
  let candidate = '';
  for (;;) {
    candidate = `DEV-${year}-${String(seq).padStart(4, '0')}`;
    if (!existing.has(candidate)) break;
    seq += 1;
  }
  return candidate;
}

/** Objet persisté en 1re ligne de notes (pas de colonne subject). */
function encodeNotes(subject: string, notes: string): string | null {
  const s = subject.trim();
  const n = notes.trim();
  if (s && n) return `Objet : ${s}\n${n}`;
  if (s) return `Objet : ${s}`;
  return n || null;
}

function decodeNotes(raw: string | null): { subject: string; notes: string } {
  if (!raw) return { subject: '', notes: '' };
  const [first, ...rest] = raw.split('\n');
  const m = first.match(/^Objet\s*:\s*(.+)$/);
  if (m) return { subject: m[1].trim(), notes: rest.join('\n').trim() };
  return { subject: '', notes: raw };
}

function readDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as Draft;
  } catch {
    return null;
  }
}

export default function QuoteCreation() {
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const [searchParams] = useSearchParams();
  const clientParam = searchParams.get('client') || '';
  const { session, role } = useAuth();
  const userId = session?.user?.id ?? 'anon';
  const draftKey = `quoteCreationDraft_${userId}`;
  const initialDraft = useMemo(() => (!editId ? readDraft(draftKey) : null), [editId, draftKey]);

  // Permissions catalogue (adapté : rôles ADMIN/USER uniquement).
  const canChooseService = role === 'ADMIN';

  const [clients, setClients] = useState<Client[]>([]);
  const [catalog, setCatalog] = useState<Service[]>([]);
  const [signerNames, setSignerNames] = useState<string[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [taxRate, setTaxRate] = useState(18);
  const [existingNumbers, setExistingNumbers] = useState<Set<string>>(new Set());
  const [sourceQuote, setSourceQuote] = useState<Quote | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(!!editId);
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  // --- Section 1 : infos générales ---
  const [clientId, setClientId] = useState(initialDraft?.clientId || clientParam || '');
  const [category, setCategory] = useState(initialDraft?.category || '');
  const [subject, setSubject] = useState(initialDraft?.subject || '');
  // --- Numéro / dates ---
  const [quoteNumber, setQuoteNumber] = useState(initialDraft?.quoteNumber || '');
  const [quoteDate, setQuoteDate] = useState(initialDraft?.quoteDate || todayISO());
  const [validUntil, setValidUntil] = useState(
    initialDraft?.validUntil || computeValidUntil(todayISO(), DEFAULT_VALIDITY),
  );
  const [validityDays, setValidityDays] = useState(initialDraft?.validityDays ?? DEFAULT_VALIDITY);
  // --- Lignes / remise / règlement / signataire ---
  const [lines, setLines] = useState<Line[]>(initialDraft?.lines?.length ? initialDraft.lines : [emptyLine()]);
  const [globalDiscountRate, setGlobalDiscountRate] = useState(initialDraft?.globalDiscountRate ?? 0);
  const [paymentTerms, setPaymentTerms] = useState(initialDraft?.paymentTerms || '');
  const [notes, setNotes] = useState(initialDraft?.notes || '');
  const [signerName, setSignerName] = useState(initialDraft?.signerName || '');
  const [signerRole, setSignerRole] = useState(initialDraft?.signerRole || '');
  const [visualStyle, setVisualStyle] = useState<QuoteVisualStyle>(initialDraft?.visualStyle || 'Classique');
  const [accentColor, setAccentColor] = useState(initialDraft?.accentColor || DEFAULT_ACCENT);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const year = Number((quoteDate || todayISO()).slice(0, 4)) || new Date().getFullYear();
  const nextSequentialNumber = useMemo(() => buildNextNumber(year, existingNumbers), [year, existingNumbers]);

  // Référentiels.
  useEffect(() => {
    void Promise.resolve(supabase.from('clients').select('*').eq('archived', false).order('name'))
      .then(({ data }) => { if (data) setClients(data as Client[]); })
      .catch(() => {});
    listServices({ activeOnly: role !== 'ADMIN' }).then(setCatalog).catch(() => {});
    getSettings().then((s) => {
      if (!s) return;
      setSettings(s);
      if (typeof s.tax_rate === 'number') setTaxRate(Number(s.tax_rate));
      if (!initialDraft && s.payment_terms) setPaymentTerms(s.payment_terms);
    }).catch(() => {});
    void Promise.resolve(supabase.from('profiles').select('full_name')).then(({ data }) => {
      if (data) setSignerNames((data as { full_name: string | null }[]).map((p) => p.full_name).filter(Boolean) as string[]);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Numéros existants (année de la date d'émission) pour la boucle anti-collision.
  useEffect(() => {
    void Promise.resolve(supabase.from('quotes').select('quote_number').like('quote_number', `DEV-${year}-%`))
      .then(({ data }) => setExistingNumbers(new Set(((data ?? []) as { quote_number: string }[]).map((r) => r.quote_number))))
      .catch(() => {});
  }, [year]);

  // Numéro prévu en création (jamais écrasé si brouillon/édition en cours).
  useEffect(() => {
    if (!editId && !quoteNumber) setQuoteNumber(nextSequentialNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextSequentialNumber, editId]);

  // Édition : pré-remplissage depuis le devis source (statut conservé).
  useEffect(() => {
    if (!editId) return;
    getQuote(editId)
      .then(({ quote, items }) => {
        setSourceQuote(quote);
        setClientId(quote.client_id);
        setQuoteNumber(quote.quote_number);
        setQuoteDate(quote.quote_date);
        setValidUntil(quote.valid_until ?? '');
        const decoded = decodeNotes(quote.notes);
        setSubject(decoded.subject);
        setNotes(decoded.notes);
        setPaymentTerms(quote.payment_terms ?? '');
        const gross = Number(quote.subtotal) || 0;
        setGlobalDiscountRate(gross > 0 ? Math.round(((Number(quote.discount) / gross) * 100) * 100) / 100 : 0);
        setLines(items.map((it) => {
          const brut = Number(it.quantity) * Number(it.unit_price);
          return {
            key: uid(), serviceId: it.service_id, description: it.description,
            qty: Number(it.quantity), unit: it.unit, unitPrice: Number(it.unit_price),
            discountRate: brut > 0 ? Math.round((Number(it.discount) / brut) * 100) : 0,
            total: Number(it.total), costPrice: 0,
          };
        }));
        setLoadingEdit(false);
      })
      .catch(() => setLoadingEdit(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  // Brouillon : sauvegarde à chaque changement (création uniquement).
  useEffect(() => {
    if (editId) return;
    const draft: Draft = {
      clientId, category, subject, quoteNumber, quoteDate, validUntil, validityDays,
      globalDiscountRate, paymentTerms, notes, signerName, signerRole, visualStyle, accentColor, lines,
    };
    try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* quota */ }
  }, [editId, draftKey, clientId, category, subject, quoteNumber, quoteDate, validUntil, validityDays,
    globalDiscountRate, paymentTerms, notes, signerName, signerRole, visualStyle, accentColor, lines]);

  // Clients autorisés : pas de commercialId dans le schéma → tous (le client
  // pré-sélectionné via ?client= reste toujours accessible).
  const allowedClients = clients;
  const categories = useMemo(
    () => [...new Set(catalog.map((s) => s.category).filter(Boolean) as string[])].sort(),
    [catalog],
  );
  const visibleCatalog = useMemo(
    () => (category ? catalog.filter((s) => s.category === category) : catalog),
    [catalog, category],
  );

  // --- Lignes ---
  const updateLine = (idx: number, patch: Partial<Line>) => {
    setLines((prev) => prev.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, ...patch };
      next.qty = Math.max(0, Number(next.qty) || 0);
      next.unitPrice = Math.max(0, Number(next.unitPrice) || 0);
      next.discountRate = Math.min(100, Math.max(0, Number(next.discountRate) || 0));
      next.costPrice = Math.max(0, Number(next.costPrice) || 0);
      next.total = computeLineTotal(next.qty, next.unitPrice, next.discountRate);
      return next;
    }));
  };

  const pickService = (idx: number, sid: string) => {
    if (!sid) { updateLine(idx, { serviceId: null }); return; }
    const s = catalog.find((c) => c.id === sid);
    if (!s) return;
    // Instantané : copie désignation/unité/tarif (coût inexistant → 0, interne).
    updateLine(idx, {
      serviceId: s.id, description: s.description || s.name,
      unit: s.unit, unitPrice: Number(s.unit_price),
    });
  };

  /** Entrée → focus cellule suivante de la ligne (hint section 3). */
  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    const tr = (e.target as HTMLElement).closest('tr');
    if (!tr) return;
    e.preventDefault();
    const fields = Array.from(tr.querySelectorAll('input, select, textarea')) as HTMLElement[];
    const next = fields[fields.indexOf(e.target as HTMLElement) + 1];
    if (next) next.focus();
  };

  // --- Totaux ---
  const grossSubtotal = lines.reduce((s, l) => s + l.total, 0);
  const discountAmount = Math.round((grossSubtotal * (Math.min(100, Math.max(0, globalDiscountRate)) || 0)) / 100);
  const netSubtotal = grossSubtotal - discountAmount;
  const taxAmount = Math.round((netSubtotal * (Number(taxRate) || 0)) / 100);
  const grandTotal = netSubtotal + taxAmount;
  const totalCost = lines.reduce((s, l) => s + l.costPrice * l.qty, 0);
  const grossMargin = grossSubtotal - totalCost;

  const resetAll = () => {
    if (!confirm('Réinitialiser le formulaire ? Le brouillon enregistré sera supprimé.')) return;
    setClientId(clientParam || '');
    setCategory('');
    setSubject('');
    setQuoteNumber(nextSequentialNumber);
    const t = todayISO();
    setQuoteDate(t);
    setValidityDays(DEFAULT_VALIDITY);
    setValidUntil(computeValidUntil(t, DEFAULT_VALIDITY));
    setLines([emptyLine()]);
    setGlobalDiscountRate(0);
    setPaymentTerms(settings?.payment_terms ?? '');
    setNotes('');
    setSignerName('');
    setSignerRole('');
    setVisualStyle('Classique');
    setAccentColor(DEFAULT_ACCENT);
    try { localStorage.removeItem(draftKey); } catch { /* noop */ }
  };

  const selectedClient = allowedClients.find((c) => c.id === clientId) ?? null;

  const pdfOpts = (): QuotePdfOptions => ({
    subject, globalDiscountRate: Math.min(100, Math.max(0, Number(globalDiscountRate) || 0)),
    accentColor, visualStyle, signerName: signerName.trim() || undefined,
    signerRole: signerRole.trim() || undefined,
  });

  /** Devis + lignes prêts pour le PDF ou la persistance (descriptions rognées). */
  const buildCurrentQuoteData = (status: Quote['status']) => {
    const header = {
      client_id: clientId,
      quote_number: quoteNumber.trim(),
      quote_date: quoteDate,
      valid_until: validUntil || null,
      subtotal: grossSubtotal,
      discount: discountAmount,
      tax: taxAmount,
      total: grandTotal,
      payment_terms: paymentTerms.trim() || null,
      notes: encodeNotes(subject, notes),
      status,
    };
    const items = lines.map((l) => ({
      service_id: l.serviceId,
      description: l.description.trim(),
      quantity: l.qty,
      unit: l.unit || 'forfait',
      unit_price: l.unitPrice,
      discount: Math.round((l.qty * l.unitPrice * l.discountRate) / 100),
      tax_rate: Number(taxRate) || 0,
    }));
    return { header, items };
  };

  /** Validation bloquante (alerts) : client, objet, lignes, montants, dates. */
  const validateQuoteForm = (): boolean => {
    if (!clientId || !allowedClients.some((c) => c.id === clientId)) { alert('Client invalide : sélectionnez un client.'); return false; }
    // Pas de contrôle "service effectif" : le service d'en-tête est un simple
    // filtre catalogue non persisté (adaptation, voir entête fichier).
    if (!subject.trim()) { alert('Objet / titre du devis obligatoire.'); return false; }
    if (!lines.length) { alert('Ajoutez au moins une ligne de prestation.'); return false; }
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.description.trim()) { alert(`Ligne ${i + 1} : description obligatoire.`); return false; }
      if (!(l.qty > 0)) { alert(`Ligne ${i + 1} : quantité > 0 requise.`); return false; }
      if (l.unitPrice < 0) { alert(`Ligne ${i + 1} : prix unitaire ≥ 0 requis.`); return false; }
      if (l.discountRate < 0 || l.discountRate > 100) { alert(`Ligne ${i + 1} : remise comprise entre 0 et 100 %.`); return false; }
    }
    if (!(grandTotal > 0)) { alert('Total net invalide : le devis doit dépasser 0 FCFA.'); return false; }
    const qd = new Date(`${quoteDate}T00:00:00`);
    if (!quoteDate || Number.isNaN(qd.getTime())) { alert('Date d’émission invalide.'); return false; }
    if (validUntil && validUntil < quoteDate) { alert('Fin de validité antérieure à la date d’émission.'); return false; }
    return true;
  };

  const buildPreviewQuote = (): { quote: Quote; items: QuoteItem[] } => {
    const { header, items } = buildCurrentQuoteData(sourceQuote?.status ?? 'brouillon');
    const quote = {
      id: editId ?? 'apercu', created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      ...header,
    } as Quote;
    return {
      quote,
      items: items.map((it) => ({
        id: uid(), quote_id: quote.id, created_at: quote.created_at, total: Math.max(0, it.quantity * it.unit_price - it.discount), ...it,
      })) as QuoteItem[],
    };
  };

  const openPreview = async (quote: Quote, items: QuoteItem[]) => {
    setPreviewing(true);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const doc = await generateQuotePdf(quote, selectedClient, items, settings, pdfOpts());
      setPreviewUrl(doc.output('bloburl').toString());
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Aperçu impossible.');
    } finally {
      setPreviewing(false);
    }
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  /** Aperçu en direct : exige ≥ 1 ligne, construit le PDF sans sauvegarder. */
  const handleLivePreview = () => {
    if (!lines.length) { alert('Ajoutez au moins une ligne pour l’aperçu.'); return; }
    const { quote, items } = buildPreviewQuote();
    void openPreview(quote, items);
  };

  /** Enregistrement (création 'brouillon', édition conserve le statut). */
  const handleSave = async (andPreview: boolean) => {
    if (!validateQuoteForm()) return;
    setBusy(true);
    try {
      let number = quoteNumber.trim() || buildNextNumber(year, existingNumbers);
      if (!editId && existingNumbers.has(number)) number = buildNextNumber(year, existingNumbers);
      const { header, items } = buildCurrentQuoteData(sourceQuote?.status ?? 'brouillon');
      header.quote_number = editId ? quoteNumber.trim() : number;
      if (editId) {
        await updateQuoteFull(editId, header, items);
      } else {
        await createQuoteFull(header, items);
      }
      try { localStorage.removeItem(draftKey); } catch { /* noop */ }
      if (andPreview) {
        const { quote, items: qItems } = buildPreviewQuote();
        quote.quote_number = header.quote_number;
        quote.clients = selectedClient
          ? { id: selectedClient.id, name: selectedClient.name, company_name: selectedClient.company_name }
          : undefined;
        await openPreview(quote, qItems);
        navigate('/quotes');
      } else {
        navigate('/quotes');
      }
    } catch (e) {
      // Conflit multi-poste (UNIQUE serveur) → régénère un numéro frais.
      const msg = e instanceof Error ? e.message : String(e);
      if (!editId && /duplicate|unique|UNIQUE/i.test(msg)) {
        try {
          const { data } = await supabase.from('quotes').select('quote_number').like('quote_number', `DEV-${year}-%`);
          const fresh = new Set(((data ?? []) as { quote_number: string }[]).map((r) => r.quote_number));
          const retry = buildNextNumber(year, fresh);
          const { header, items } = buildCurrentQuoteData('brouillon');
          header.quote_number = retry;
          await createQuoteFull(header, items);
          try { localStorage.removeItem(draftKey); } catch { /* noop */ }
          navigate('/quotes');
          return;
        } catch (e2) {
          alert(e2 instanceof Error ? e2.message : 'Enregistrement impossible.');
        }
      } else {
        alert(msg || 'Enregistrement impossible.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (loadingEdit) return <div className="logic-state">Chargement du devis…</div>;

  return (
    <div className="qc-page">
      {/* Header */}
      <div className="qc-header no-print">
        <button type="button" className="btn btn-outline-secondary btn-back" onClick={() => navigate(-1)}>← Retour</button>
        <div>
          <h2 className="qc-title">{editId ? `Modifier le devis ${sourceQuote?.quote_number ?? ''}` : 'Créer un nouveau devis'}</h2>
          <p className="qc-subtitle">N° référence prévu : {editId ? quoteNumber : (quoteNumber || nextSequentialNumber)}</p>
        </div>
      </div>

      {/* Section 1 — Infos générales */}
      <section className="qc-section">
        <div className="qc-section-head"><h5>1 · Informations générales</h5></div>
        <div className="qc-section-body qc-grid">
          <div className="qc-field span-4">
            <label className="form-label">Client *</label>
            <select className="form-select" value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">— Choisir —</option>
              {allowedClients.map((c) => (
                <option key={c.id} value={c.id}>{c.company_name || c.name}</option>
              ))}
            </select>
          </div>
          <div className="qc-field span-4">
            <label className="form-label">Affaire (optionnel)</label>
            <select className="form-select" disabled title="Pas de table affaires dans le schéma — réserve d’évolution">
              <option value="">— Aucune affaire (non géré) —</option>
            </select>
          </div>
          {canChooseService && (
            <div className="qc-field span-4">
              <label className="form-label">Service * (filtre catalogue)</label>
              <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">— Tous —</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          )}
          <div className="qc-field span-12">
            <label className="form-label">Objet / Titre *</label>
            <input
              className="form-control" value={subject} onChange={(e) => setSubject(e.target.value)}
              placeholder="Prestation d’assistance technique…" maxLength={160}
            />
          </div>
        </div>
      </section>

      {/* Section 2 — Dates & validité */}
      <section className="qc-section">
        <div className="qc-section-head"><h5>2 · Dates &amp; validité</h5></div>
        <div className="qc-section-body qc-grid">
          <div className="qc-field span-4">
            <label className="form-label">Date d’émission</label>
            <input
              type="date" className="form-control" value={quoteDate}
              onChange={(e) => {
                const v = e.target.value;
                setQuoteDate(v);
                if (v) setValidUntil(computeValidUntil(v, validityDays));
              }}
            />
          </div>
          <div className="qc-field span-4">
            <label className="form-label">Fin de validité</label>
            <input type="date" className="form-control" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </div>
          <div className="qc-field span-4">
            <label className="form-label">Durée</label>
            <div className="qc-presets">
              {VALIDITY_PRESETS.map((d) => (
                <button
                  key={d} type="button"
                  className={`qc-preset${validityDays === d && validUntil === computeValidUntil(quoteDate, d) ? ' active' : ''}`}
                  onClick={() => { setValidityDays(d); if (quoteDate) setValidUntil(computeValidUntil(quoteDate, d)); }}
                >{d}j</button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3 — Prestations & services */}
      <section className="qc-section">
        <div className="qc-section-head">
          <h5>3 · Prestations &amp; services</h5>
          <p className="qc-hint">Astuce : la touche Entrée passe à la cellule suivante de la ligne.</p>
        </div>
        <div className="qc-section-body">
          <div className="qc-table-wrap">
            <table className="prestations-table">
              <thead>
                <tr>
                  <th>Service catalogue</th><th>Description</th><th>Qté</th><th>Unité</th>
                  <th>Prix unit.</th><th>Remise %</th><th>Total net</th><th>Marge 🔒</th><th></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const margin = l.total - l.costPrice * l.qty;
                  return (
                    <tr key={l.key} onKeyDown={handleCellKeyDown}>
                      <td style={{ minWidth: 170 }}>
                        <select className="form-select form-select-sm" value={l.serviceId ?? ''} onChange={(e) => pickService(i, e.target.value)}>
                          <option value="">— Ligne libre —</option>
                          {visibleCatalog.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                        </select>
                      </td>
                      <td style={{ minWidth: 200 }}>
                        <input className="form-control form-control-sm" value={l.description} onChange={(e) => updateLine(i, { description: e.target.value })} placeholder="Désignation" />
                      </td>
                      <td style={{ width: 80 }}>
                        <input className="form-control form-control-sm num" type="number" min={0} step="any" value={l.qty} onChange={(e) => updateLine(i, { qty: Number(e.target.value) })} />
                      </td>
                      <td style={{ width: 110 }}>
                        <input className="form-control form-control-sm" value={l.unit} onChange={(e) => updateLine(i, { unit: e.target.value })} list="qc-units" />
                      </td>
                      <td style={{ width: 120 }}>
                        <input className="form-control form-control-sm num" type="number" min={0} step="any" value={l.unitPrice} onChange={(e) => updateLine(i, { unitPrice: Number(e.target.value) })} />
                      </td>
                      <td style={{ width: 80 }}>
                        <input className="form-control form-control-sm num" type="number" min={0} max={100} step="any" value={l.discountRate} onChange={(e) => updateLine(i, { discountRate: Number(e.target.value) })} />
                      </td>
                      <td className="net-cell" style={{ whiteSpace: 'nowrap' }}>
                        {l.total.toLocaleString('fr-FR')}{l.discountRate > 0 && <span className="pct"> (-{l.discountRate} %)</span>}
                      </td>
                      <td className="marge-lock" style={{ minWidth: 150 }} title="Interne : coût et marge exclus du PDF et de la base">
                        <input
                          className="form-control form-control-sm num" type="number" min={0} step="any"
                          value={l.costPrice} onChange={(e) => updateLine(i, { costPrice: Number(e.target.value) })}
                          placeholder="Coût unit." aria-label={`Coût unitaire ligne ${i + 1}`}
                        />
                        <span className={`marge-val${margin >= 0 ? ' pos' : ' neg'}`}>{margin.toLocaleString('fr-FR')}</span>
                      </td>
                      <td>
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={lines.length <= 1}>✕</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <datalist id="qc-units">{COMMON_UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          <div className="mt-2">
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setLines([...lines, emptyLine()])}>+ Ajouter une ligne</button>
          </div>
          {totalCost > 0 && (
            <div className="qc-profit">
              <strong>Rentabilité (interne, exclue du PDF)</strong><span className="badge-interne">INTERNE</span>
              <div>Vente totale : {grossSubtotal.toLocaleString('fr-FR')} FCFA · Coût global : {totalCost.toLocaleString('fr-FR')} FCFA · Marge brute : {grossMargin.toLocaleString('fr-FR')} FCFA ({grossSubtotal > 0 ? Math.round((grossMargin / grossSubtotal) * 1000) / 10 : 0} %)</div>
            </div>
          )}
        </div>
      </section>

      {/* Section 4 — Remise globale */}
      <section className="qc-section">
        <div className="qc-section-head"><h5>4 · Remise globale</h5></div>
        <div className="qc-section-body qc-grid">
          <div className="qc-field span-4">
            <label className="form-label">Remise (%)</label>
            <input
              className="form-control" type="number" min={0} max={100} step={0.5}
              value={globalDiscountRate} onChange={(e) => setGlobalDiscountRate(Number(e.target.value))}
            />
          </div>
          <div className="qc-field span-8 justify-content-end">
            {discountAmount > 0
              ? <div className="qc-discount-line">-{discountAmount.toLocaleString('fr-FR')} FCFA ({globalDiscountRate} %)</div>
              : <div className="text-muted">Aucune remise globale.</div>}
          </div>
        </div>
      </section>

      {/* Section 5 — Règlement & conditions */}
      <section className="qc-section">
        <div className="qc-section-head"><h5>5 · Règlement &amp; conditions</h5></div>
        <div className="qc-section-body qc-grid">
          <div className="qc-field span-12">
            <label className="form-label">Conditions de règlement</label>
            <input className="form-control" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} list="qc-terms" placeholder="50% à la commande, solde à la livraison" />
            <datalist id="qc-terms">{COMMON_PAYMENT_TERMS.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          <div className="qc-field span-12">
            <label className="form-label">Notes</label>
            <textarea className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Frais de déplacement inclus…" />
          </div>
        </div>
      </section>

      {/* Section 6 — Signataire & design */}
      <section className="qc-section">
        <div className="qc-section-head"><h5>6 · Signataire &amp; design (appliqués au PDF uniquement)</h5></div>
        <div className="qc-section-body qc-grid">
          <div className="qc-field span-4">
            <label className="form-label">Nom du signataire</label>
            <input className="form-control" value={signerName} onChange={(e) => setSignerName(e.target.value)} list="qc-signers" placeholder={session?.user?.email?.split('@')[0] ?? 'Nom'} />
            <datalist id="qc-signers">{signerNames.map((n) => <option key={n} value={n} />)}</datalist>
          </div>
          <div className="qc-field span-4">
            <label className="form-label">Rôle</label>
            <input className="form-control" value={signerRole} onChange={(e) => setSignerRole(e.target.value)} placeholder={role === 'ADMIN' ? 'Direction Générale' : 'Commercial'} />
          </div>
          <div className="qc-field span-2">
            <label className="form-label">Style visuel</label>
            <select className="form-select" value={visualStyle} onChange={(e) => setVisualStyle(e.target.value as QuoteVisualStyle)}>
              <option value="Classique">Classique</option>
              <option value="Moderne">Moderne</option>
              <option value="Minimaliste">Minimaliste</option>
            </select>
          </div>
          <div className="qc-field span-2">
            <label className="form-label">Couleur principale</label>
            <input type="color" className="form-control form-control-color w-100" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
          </div>
        </div>
      </section>

      {/* Section 7 — Totaux */}
      <section className="qc-section">
        <div className="qc-section-head"><h5>7 · Totaux</h5></div>
        <div className="qc-section-body">
          <div className="qc-totals">
            <div>Montant brut : {grossSubtotal.toLocaleString('fr-FR')} FCFA</div>
            {discountAmount > 0 && <div className="qc-discount-line">Remise : -{discountAmount.toLocaleString('fr-FR')} FCFA ({globalDiscountRate} %)</div>}
            <div>Net : {netSubtotal.toLocaleString('fr-FR')} FCFA · TVA ({taxRate} %) : {taxAmount.toLocaleString('fr-FR')} FCFA</div>
            <div className="grand-total">Total net : {grandTotal.toLocaleString('fr-FR')} {settings?.currency ?? 'FCFA'}</div>
          </div>
        </div>
      </section>

      {/* Section 8 — Actions */}
      <section className="qc-section no-print">
        <div className="qc-section-head"><h5>8 · Actions</h5></div>
        <div className="qc-section-body">
          <div className="qc-actions">
            <button type="button" className="btn btn-outline-secondary" onClick={resetAll}>Réinitialiser</button>
            <button type="button" className="btn btn-outline-primary" onClick={handleLivePreview} disabled={previewing}>
              👁 {previewing ? 'Aperçu…' : 'Aperçu en direct'}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void handleSave(false)} disabled={busy}>
              💾 {busy ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button type="button" className="btn btn-save-preview" onClick={() => void handleSave(true)} disabled={busy}>
              Enregistrer &amp; prévisualiser PDF
            </button>
          </div>
        </div>
      </section>

      {/* Modale prévisualisation PDF */}
      {previewUrl && (
        <div className="qc-preview-backdrop" onClick={closePreview}>
          <div className="qc-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="qc-preview-head">
              <strong>Aperçu PDF — {quoteNumber || nextSequentialNumber}</strong>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={closePreview}>✕ Fermer</button>
            </div>
            <div className="qc-preview-body">
              <iframe title="Aperçu PDF du devis" src={previewUrl} />
            </div>
            <div className="qc-preview-foot">
              <button
                type="button" className="btn btn-sm btn-primary"
                onClick={() => {
                  const { quote, items } = buildPreviewQuote();
                  void saveQuotePdf(quote, selectedClient, items, settings, pdfOpts());
                }}
              >Télécharger</button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={closePreview}>Fermer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
