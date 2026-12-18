/* Overlay local des données "rentabilité" des factures clients.
   ------------------------------------------------------------------
   ADAPTATION : la table public.client_invoices ne porte NI coût, NI prime/
   commission, NI commercial, NI service/catégorie structurés (voir
   supabase/migrations/0001_init.sql). Pour ne pas altérer le schéma,
   ces champs vivent dans le localStorage du poste (clé par facture),
   exactement comme le brouillon de QuoteCreation.

   Conséquences assumées :
   - les montants persistés (TTC, payé, reste, statut) restent la source
     de vérité multi-poste (Supabase) ;
   - coûts / primes / marges / commercial / service sont une lecture
     locale (même navigateur) : absents = 0 / '—' / 'GÉNÉRAL'.
   - l'import Excel écrit à la fois Supabase (facture + 1er paiement) et
     l'overlay (coût, prime auto 10 %, commercial, service, catégorie).

   Évolution future possible : migration ajoutant cost_amount,
   commission_amount, commercial_name, service_name à client_invoices —
   les helpers ci-dessous centralisent l'accès pour une bascule facile. */

export interface InvoiceExtras {
  costAmount: number; // Montant utilisé (coût)
  commissionAmount: number; // Prime / commission saisie (défaut auto 10 % marge)
  commercialName: string; // Commercial (saisie libre / liste profils)
  serviceName: string; // Service (défaut GÉNÉRAL)
  category: string; // Catégorie libre
}

const KEY = 'invoiceExtras_v1';

export const emptyExtras: InvoiceExtras = {
  costAmount: 0,
  commissionAmount: 0,
  commercialName: '',
  serviceName: 'GÉNÉRAL',
  category: '',
};

function readAll(): Record<string, InvoiceExtras> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, InvoiceExtras>;
  } catch {
    return {};
  }
}

export function getInvoiceExtras(invoiceId: string): InvoiceExtras {
  return { ...emptyExtras, ...(readAll()[invoiceId] ?? {}) };
}

export function setInvoiceExtras(invoiceId: string, extras: InvoiceExtras) {
  try {
    const all = readAll();
    all[invoiceId] = extras;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* quota plein : la facture reste valide sans extras */
  }
}

export function removeInvoiceExtras(invoiceId: string) {
  try {
    const all = readAll();
    delete all[invoiceId];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* noop */
  }
}

/* ---- Calculs imposés (identiques partout : registre, modales, import) ---- */

export const grossMarginOf = (total: number, cost: number) => Math.max(0, Number(total) - Number(cost));

export const commissionRateOf = (gross: number, commission: number) =>
  gross > 0 ? Math.round((Number(commission) / gross) * 100) : 0;

export const autoCommissionOf = (gross: number) => Math.round(gross * 0.1);

export const hinovMarginOf = (gross: number, commission: number) => gross - Number(commission);

export const remainingOf = (total: number, paid: number) => Math.max(0, Number(total) - Number(paid));
