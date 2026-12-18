import type { ClientInvoice } from '../types/database';

type AnyInvoice = Pick<ClientInvoice, 'due_date' | 'status'>;

/** RESTE = TTC - TOTAL PAIEMENTS VALIDES (annulés exclus en amont) */
export function resteAPayer(totalTTC: number, totalPaye: number): number {
  return Math.max(0, Number(totalTTC) - Number(totalPaye));
}

export function isOverdue(invoice: AnyInvoice, reste: number): boolean {
  if (invoice.status === 'annulee' || invoice.status === 'payee') return false;
  if (reste <= 0) return false;
  if (!invoice.due_date) return false;
  return new Date(invoice.due_date) < new Date(new Date().toISOString().slice(0, 10));
}

/** Statut automatique côté front (la source de vérité reste calculée depuis les paiements). */
export function computeInvoiceStatus(
  totalTTC: number,
  totalPaye: number,
  dueDate: string | null,
  currentStatus: ClientInvoice['status'],
): ClientInvoice['status'] {
  if (currentStatus === 'annulee') return 'annulee';
  const today = new Date().toISOString().slice(0, 10);
  if (totalPaye <= 0) {
    if (dueDate && dueDate < today) return 'en_retard';
    return 'a_payer';
  }
  if (totalPaye >= totalTTC) return 'payee';
  if (dueDate && dueDate < today) return 'en_retard';
  return 'partiellement_payee';
}

/** Prochain numéro : DEV-2026-0001 / FAC-2026-0001 / FF-2026-0001 (unicité garantie par contrainte SQL + compteurs). */
export function nextNumber(prefix: 'DEV' | 'FAC' | 'FF', year: number, existing: string[]): string {
  let max = 0;
  for (const n of existing) {
    const m = n.match(new RegExp(`^${prefix}-${year}-(\\d+)$`));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}-${year}-${String(max + 1).padStart(4, '0')}`;
}

/**
 * Numérotation registre mensuel : FAC-{AAAA}-{MM}-{aléatoire 1000-9999}.
 * Boucle anti-collision (50 essais) sur l'existant ; la contrainte UNIQUE
 * SQL tranche en cas de conflit multi-poste (rattrapé → régénération).
 */
export function nextInvoiceNumber(year: number, month: number, existing: Set<string> | string[]): string {
  const set = Array.isArray(existing) ? new Set(existing) : existing;
  const mm = String(month).padStart(2, '0');
  for (let i = 0; i < 50; i++) {
    const rand = 1000 + Math.floor(Math.random() * 9000);
    const candidate = `FAC-${year}-${mm}-${rand}`;
    if (!set.has(candidate)) return candidate;
  }
  throw new Error('Numérotation saturée : réessayez.');
}
