import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  addClientPayment, createClientInvoiceFull, updateClientInvoice, updateClientInvoiceStatus,
  type InvoiceWithPaid,
} from '../../services/invoices';
import type { Client, Service } from '../../types/database';
import { MOIS_FR } from '../../types/database';
import { computeInvoiceStatus, nextInvoiceNumber } from '../../utils/invoice';
import {
  autoCommissionOf, commissionRateOf, getInvoiceExtras, grossMarginOf, hinovMarginOf, remainingOf, setInvoiceExtras,
} from '../../utils/invoiceExtras';
import { todayISO } from '../../utils/format';

/* Modales du registre mensuel (adaptations : alert() au lieu de
   react-hot-toast — lib absente du package.json, cohérence codebase —,
   symboles natifs au lieu de lucide.
   paymentTerms '30 jours' implicite : pas de colonne dédiée, due_date =
   livraison + 30 j. Schéma sans commercialId côté client : l'auto-liaison
   commercial sur match exact client se limite au rapprochement par nom. */

/** Commercial affichable dans le dropdown custom (email optionnel : la
 *  table profiles ne porte que full_name + role, pas d'email). */
export interface Commercial {
  name: string;
  role: string;
  email?: string;
}

/** Affichage formaté milliers fr-FR, vide si 0. */
export function formatNumberDisplay(value: number): string {
  if (!Number(value)) return '';
  return Number(value).toLocaleString('fr-FR');
}

/** Parse saisie formatée : strip espaces (insécables inclus) + non-chiffres. */
export function handleFormattedNumberChange(raw: string): number {
  return Number(raw.replace(/[^\d]/g, '')) || 0;
}

export function MoneyInput({ value, onChange, placeholder, accent }: {
  value: number; onChange: (n: number) => void; placeholder?: string; accent?: string;
}) {
  return (
    <input
      className="form-control reg-money" style={accent ? { borderColor: accent } : undefined}
      value={formatNumberDisplay(value)} placeholder={placeholder} inputMode="numeric"
      onChange={(e) => onChange(handleFormattedNumberChange(e.target.value))}
    />
  );
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ------------------------- Création / Édition ------------------------- */

export function InvoiceFormModal({ invoice, clients, commercials, services, taxRate, currency, defaultYear, defaultMonth, existingNumbers, onClose, onSaved }: {
  invoice: InvoiceWithPaid | null;
  clients: Client[];
  commercials: Commercial[];
  services: Service[];
  taxRate: number;
  currency: string;
  defaultYear: number;
  defaultMonth: number;
  existingNumbers: string[];
  onClose: () => void;
  onSaved: (year: number, month: number) => void;
}) {
  const isEdit = !!invoice;
  const extras = useMemo(() => (invoice ? getInvoiceExtras(invoice.id) : null), [invoice]);
  // Liste stricte : services créés (nom non vide) uniquement.
  const createdServices = useMemo(
    () => services.filter((s) => (s.name ?? '').trim() !== ''),
    [services],
  );
  const invDate = invoice?.invoice_date ?? '';
  const [periodYear, setPeriodYear] = useState(invDate ? Number(invDate.slice(0, 4)) : defaultYear);
  const [periodMonth, setPeriodMonth] = useState(invDate ? Number(invDate.slice(5, 7)) : defaultMonth);
  const [clientName, setClientName] = useState(
    invoice ? ((invoice.clients?.company_name ?? invoice.clients?.name ?? '') || '') : '');
  // clientId auto-lié sur match exact (résolu live + au save).
  const [clientId, setClientId] = useState<string | null>(invoice?.client_id ?? null);
  const [commercialName, setCommercialName] = useState(extras?.commercialName ?? '');
  const [serviceName, setServiceName] = useState(extras?.serviceName ?? 'GÉNÉRAL');
  const [category, setCategory] = useState(extras?.category ?? '');
  const [designation, setDesignation] = useState(invoice?.description ?? '');
  const [designationDirty, setDesignationDirty] = useState(isEdit);
  const [deliveryDate, setDeliveryDate] = useState(invDate || todayISO());
  const [paymentDate, setPaymentDate] = useState('');
  const [total, setTotal] = useState(Number(invoice?.total) || 0);
  const [cost, setCost] = useState(extras?.costAmount ?? 0);
  const [commission, setCommission] = useState(extras?.commissionAmount ?? 0);
  const [alreadyPaid, setAlreadyPaid] = useState(0);
  const [commOpen, setCommOpen] = useState(false);
  const [commSearch, setCommSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const commRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (commRef.current && !commRef.current.contains(e.target as Node)) setCommOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Désignation suggérée depuis service/catégorie (création, tant que non éditée).
  useEffect(() => {
    if (!designationDirty) setDesignation(`${serviceName}${category ? ` — ${category}` : ''}`);
  }, [serviceName, category, designationDirty]);

  const gross = grossMarginOf(total, cost);
  const hinov = hinovMarginOf(gross, commission);
  const remaining = remainingOf(total, isEdit ? (invoice?.total_paye ?? 0) : alreadyPaid);

  const findClientExact = (name: string): Client | undefined => {
    const norm = name.trim().toLowerCase();
    if (!norm) return undefined;
    return clients.find((c) => (c.company_name || c.name || '').trim().toLowerCase() === norm
      || c.name.trim().toLowerCase() === norm);
  };

  /** Saisie client : auto-lie clientId + commercial (rapprochement par nom)
   *  dès le match exact sur la datalist. */
  const handleClientChange = (name: string) => {
    setClientName(name);
    const found = findClientExact(name);
    setClientId(found ? found.id : null);
    if (found && !commercialName) {
      const norm = (found.company_name || found.name || '').trim().toLowerCase();
      const match = commercials.find((c) => c.name.trim().toLowerCase() === norm);
      if (match) setCommercialName(match.name);
    }
  };

  const resolveClientId = async (name: string): Promise<string> => {
    const found = findClientExact(name);
    if (found) return found.id;
    if (isEdit && invoice) return invoice.client_id;
    const { data, error } = await supabase.from('clients').insert({ name: name.trim(), type: 'entreprise' }).select('id').single();
    if (error) throw new Error(`Client introuvable et création impossible : ${error.message}`);
    return (data as { id: string }).id;
  };

  const save = async () => {
    if (!clientName.trim()) { alert('Client / Affaires obligatoire.'); return; }
    if (!(total > 0)) { alert('Total à payer invalide (> 0 requis).'); return; }
    if (!deliveryDate) { alert('Date de livraison obligatoire.'); return; }
    setBusy(true);
    setError(null);
    try {
      const resolvedClientId = clientId ?? await resolveClientId(clientName);
      const due = addDays(deliveryDate, 30); // paymentTerms '30 jours' implicite.
      const rate = Number(taxRate) || 0;
      const ht = Math.round(total / (1 + rate / 100));
      const paid0 = isEdit ? 0 : Math.min(alreadyPaid, total);
      // Prime : saisie libre ; si vide + commercial + marge → auto 10 %.
      const finalCommission = commission > 0 ? commission
        : commercialName && gross > 0 ? autoCommissionOf(gross) : 0;
      // Payload complet : gross / commission / hinov / remaining / taux.
      const finalGross = grossMarginOf(total, cost);
      const finalHinov = hinovMarginOf(finalGross, finalCommission);
      const commissionRate = commissionRateOf(finalGross, finalCommission);
      const finalRemaining = remainingOf(total, isEdit ? (invoice?.total_paye ?? 0) : paid0);
      void finalHinov; void finalRemaining; void commissionRate;
      const status = computeInvoiceStatus(total, isEdit ? (invoice?.total_paye ?? 0) : paid0, due, invoice?.status ?? 'a_payer');
      const description = (designation.trim() || `${serviceName}${category ? ` — ${category}` : ''}`) || null;
      if (isEdit && invoice) {
        await updateClientInvoice(invoice.id, {
          client_id: resolvedClientId, invoice_date: deliveryDate, due_date: due, description,
          subtotal: ht, tax: total - ht, total, status,
          notes: invoice.notes ?? null,
        });
        setInvoiceExtras(invoice.id, {
          costAmount: cost, commissionAmount: finalCommission,
          commercialName, serviceName: serviceName || 'GÉNÉRAL', category,
        });
      } else {
        const number = nextInvoiceNumber(periodYear, periodMonth, existingNumbers);
        const id = await createClientInvoiceFull({
          client_id: resolvedClientId, invoice_number: number, invoice_date: deliveryDate, due_date: due,
          description, subtotal: ht, tax: total - ht, total, status,
        });
        if (paid0 > 0) {
          await addClientPayment({
            invoice_id: id, amount: paid0, payment_date: paymentDate || deliveryDate,
            payment_method: 'autre', reference: null, notes: 'Montant déjà payé reporté à la création',
          });
          await updateClientInvoiceStatus(id, computeInvoiceStatus(total, paid0, due, 'a_payer'));
        }
        setInvoiceExtras(id, {
          costAmount: cost, commissionAmount: finalCommission,
          commercialName, serviceName: serviceName || 'GÉNÉRAL', category,
        });
      }
      onSaved(periodYear, periodMonth);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Enregistrement impossible.';
      if (/duplicate|unique|UNIQUE/i.test(msg)) setError(`${msg} — Régénérez (rouvrez la modale).`);
      else setError(msg);
      setBusy(false);
    }
  };

  const filteredCommercials = commercials.filter((c) => {
    const q = commSearch.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q)
      || c.role.toLowerCase().includes(q)
      || (c.email ?? '').toLowerCase().includes(q);
  });
  const selectedCommercial = commercials.find((c) => c.name === commercialName);

  return (
    <div className="reg-modal-backdrop" onClick={onClose}>
      <div className="reg-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="reg-modal-head">
          <strong>{isEdit ? 'Modifier ligne' : 'Ajouter une facture'}</strong>
          <button className="btn btn-sm btn-outline-secondary" onClick={onClose}>✕</button>
        </div>
        <div className="reg-modal-body">
          {error && <div className="alert alert-danger py-2">{error}</div>}

          <div className="reg-block-period">
            <span className="reg-block-title">Période d’imputation</span>
            <div className="row g-2">
              <div className="col-6">
                <label className="form-label">Mois</label>
                <select className="form-select" value={periodMonth} onChange={(e) => setPeriodMonth(Number(e.target.value))}>
                  {MOIS_FR.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div className="col-6">
                <label className="form-label">Année</label>
                <select className="form-select" value={periodYear} onChange={(e) => setPeriodYear(Number(e.target.value))}>
                  {[2024, 2025, 2026, 2027, 2028].map((yy) => <option key={yy} value={yy}>{yy}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="row g-2 mt-1">
            <div className="col-md-6">
              <label className="form-label">Client / Affaires *</label>
              <input
                className="form-control" value={clientName} onChange={(e) => handleClientChange(e.target.value)}
                list="reg-clients" placeholder="Nom client ou affaire" />
              <datalist id="reg-clients">
                {clients.map((c) => <option key={c.id} value={c.company_name || c.name} />)}
              </datalist>
            </div>
            <div className="col-md-6">
              <label className="form-label">Commercial</label>
              <div className="reg-comm" ref={commRef}>
                <button type="button" className="btn btn-outline-secondary reg-comm-btn" onClick={() => setCommOpen((o) => !o)}>
                  {selectedCommercial ? (
                    <><span className="reg-avatar">{selectedCommercial.name.trim().charAt(0).toUpperCase()}</span>
                      <span className="text-truncate">{selectedCommercial.name}</span>
                      <span className="badge text-bg-light">{selectedCommercial.role}</span></>
                  ) : <span className="text-muted">— Aucun —</span>}
                  {commercialName && (
                    <span className="reg-comm-x" role="button" aria-label="Effacer le commercial"
                      onClick={(e) => { e.stopPropagation(); setCommercialName(''); }}>✕</span>
                  )}
                  <span aria-hidden="true">▾</span>
                </button>
                {commOpen && (
                  <div className="reg-comm-menu">
                    <input className="form-control form-control-sm mb-1" placeholder="Rechercher nom / rôle / email…"
                      value={commSearch} onChange={(e) => setCommSearch(e.target.value)} />
                    <button type="button" className="reg-comm-item" onClick={() => { setCommercialName(''); setCommOpen(false); }}>
                      <span className="text-muted">Aucun</span>
                      <span className="ms-auto">{commercialName === '' && <span>✓</span>}</span>
                    </button>
                    {filteredCommercials.map((c) => (
                      <button type="button" key={c.name} className="reg-comm-item"
                        onClick={() => { setCommercialName(c.name); setCommOpen(false); }}>
                        <span className="reg-avatar">{c.name.trim().charAt(0).toUpperCase()}</span>
                        <span className="text-truncate">
                          <span className="d-block">{c.name}</span>
                          {c.email && <small className="text-muted d-block text-truncate">{c.email}</small>}
                        </span>
                        <span className="badge text-bg-light">{c.role}</span>
                        <span className="ms-auto">{commercialName === c.name && <span>✓</span>}</span>
                      </button>
                    ))}
                    {filteredCommercials.length === 0 && (
                      <div className="text-muted small px-2 py-1">Aucun commercial trouvé.</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="row g-2 mt-1">
            <div className="col-md-6">
              <label className="form-label">Service *</label>
              {createdServices.length === 0 ? (
                <div className="alert alert-warning py-2 mb-0">Aucun service créé — <a href="/services">créer un service</a>.</div>
              ) : (
                <select className="form-select" value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}>
                  {createdServices.map((s) => <option key={s.id} value={s.name}>{s.code} — {s.name}</option>)}
                  {!createdServices.some((s) => s.name === serviceName) && <option value={serviceName}>{serviceName}</option>}
                </select>
              )}
            </div>
            <div className="col-md-6">
              <label className="form-label">Catégorie</label>
              <input className="form-control" value={category} onChange={(e) => setCategory(e.target.value.toUpperCase())}
                placeholder="CARTOUCHE / CASQUE / MACARON…" />
            </div>
          </div>

          <div className="mt-2">
            <label className="form-label">Désignation (facture)</label>
            <input className="form-control" value={designation}
              onChange={(e) => { setDesignation(e.target.value); setDesignationDirty(true); }} />
          </div>

          <div className="row g-2 mt-1">
            <div className="col-6">
              <label className="form-label">Date de livraison *</label>
              <input type="date" className="form-control" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </div>
            {!isEdit && (
              <div className="col-6">
                <label className="form-label">Date de paiement (optionnel)</label>
                <input type="date" className="form-control" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
              </div>
            )}
          </div>

          <div className="reg-block-amounts">
            <div className="row g-2">
              <div className="col-6 col-md-3">
                <label className="form-label">Total à payer *</label>
                <MoneyInput value={total} onChange={setTotal} placeholder="0" />
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label">Montant utilisé</label>
                <MoneyInput value={cost} onChange={setCost} placeholder="0" accent="#D97706" />
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label">Prime {commercialName && gross > 0 && (
                  <button type="button" className="btn btn-sm btn-link p-0 ms-1"
                    onClick={() => setCommission(autoCommissionOf(gross))}>Auto 10%</button>)}
                </label>
                <MoneyInput value={commission} onChange={setCommission} placeholder="0" accent="#8B5CF6" />
              </div>
              {!isEdit && (
                <div className="col-6 col-md-3">
                  <label className="form-label">Total déjà payé</label>
                  <MoneyInput value={alreadyPaid} onChange={setAlreadyPaid} placeholder="0" accent="#0D9488" />
                </div>
              )}
            </div>
            <div className="reg-synthesis">
              <div className="reg-syn"><span>Marge brute</span><strong>{gross.toLocaleString('fr-FR')}</strong></div>
              <div className="reg-syn"><span>Prime saisie</span><strong>{commission.toLocaleString('fr-FR')}</strong></div>
              <div className="reg-syn"><span>Marge HINOV</span><strong>{hinov.toLocaleString('fr-FR')}</strong></div>
              <div className={`reg-syn${remaining === 0 ? ' ok' : ' due'}`}>
                <span>Reste</span><strong>{remaining.toLocaleString('fr-FR')}</strong>
              </div>
            </div>
            <small className="text-muted">Montants en {currency} · TVA {taxRate} % appliquée à l’enregistrement (HT + TVA = TTC).</small>
          </div>
        </div>
        <div className="reg-modal-foot">
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------- Encaisser ------------------------- */

export function InvoicePaymentModal({ invoice, paid, remaining, clientLabel, currency, onClose, onSaved }: {
  invoice: InvoiceWithPaid; paid: number; remaining: number; clientLabel: string;
  currency: string; onClose: () => void; onSaved: () => void;
}) {
  const [amount, setAmount] = useState(remaining);
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState('Virement');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!(amount > 0)) { alert('Montant invalide (> 0 requis).'); return; }
    if (amount > remaining) { alert(`Montant supérieur au reste dû (${remaining.toLocaleString('fr-FR')} ${currency}).`); return; }
    setBusy(true);
    setError(null);
    try {
      await addClientPayment({
        invoice_id: invoice.id, amount, payment_date: date, payment_method: method,
        reference: reference.trim() || null, notes: null,
      });
      await updateClientInvoiceStatus(invoice.id,
        computeInvoiceStatus(Number(invoice.total), paid + amount, invoice.due_date, invoice.status));
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Encaissement impossible.');
      setBusy(false);
    }
  };

  return (
    <div className="reg-modal-backdrop" onClick={onClose}>
      <div className="reg-modal reg-modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="reg-modal-head">
          <strong>Encaisser un règlement</strong>
          <button className="btn btn-sm btn-outline-secondary" onClick={onClose}>✕</button>
        </div>
        <div className="reg-modal-body">
          {error && <div className="alert alert-danger py-2">{error}</div>}
          <p className="mb-2"><strong>{clientLabel}</strong> — {invoice.invoice_number}<br />
            <span className="text-muted">Total : {Number(invoice.total).toLocaleString('fr-FR')} {currency} · Reste : {remaining.toLocaleString('fr-FR')} {currency}</span></p>
          <label className="form-label">Montant *</label>
          <MoneyInput value={amount} onChange={setAmount} placeholder="0" accent="#0D9488" />
          <div className="row g-2 mt-1">
            <div className="col-6">
              <label className="form-label">Date</label>
              <input type="date" className="form-control" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="col-6">
              <label className="form-label">Mode</label>
              <select className="form-select" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option>Espèces</option><option>Virement</option><option>Chèque</option>
                <option>Mobile Money</option><option>Wave</option><option>Orange</option>
              </select>
            </div>
          </div>
          <div className="mt-2">
            <label className="form-label">Référence (optionnel)</label>
            <input className="form-control" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° reçu, réf. virement…" />
          </div>
        </div>
        <div className="reg-modal-foot">
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Encaissement…' : 'Encaisser'}
          </button>
        </div>
      </div>
    </div>
  );
}
