import * as XLSX from 'xlsx';
import { MOIS_FR } from '../types/database';
import type { InvoiceWithPaid } from '../services/invoices';

/* Import / Export Excel du registre mensuel (13 colonnes).
   Mapping import imposé : col0 client · 1 commercial · 2 livraison ·
   3 paiement · 4 service (défaut INFORMATIQUE) · 5 catégorie ·
   6 total à payer · 7 montant utilisé · 11 total payé.
   Lignes ignorées : vides ou dont col0 contient CLIENT/TOTAL/PAGE. */

export interface ParsedInvoiceRow {
  clientName: string;
  commercialName: string;
  deliveryDate: string; // ISO yyyy-mm-dd
  paymentDate: string | null;
  serviceName: string;
  category: string;
  total: number;
  cost: number;
  paid: number;
  periodYear: number;
  periodMonth: number;
}

const SKIP_RE = /client|total|page/i;

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[\s\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function isoDate(v: unknown, fallback: string): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === 'string' && v.trim()) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    const m = v.match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);
    if (m) {
      const yy = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${yy}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    // N° série Excel éventuel (cellDates:false par sécurité).
    const base = new Date(Date.UTC(1899, 11, 30));
    const d = new Date(base.getTime() + v * 86400000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return fallback;
}

/** Mois détecté via le nom de feuille (nom FR, "09", "2026-09"…) sinon mois courant du registre. */
export function sheetMonth(name: string, fallbackMonth: number): number {
  const lower = name.toLowerCase();
  const idx = MOIS_FR.findIndex((m) => lower.includes(m.toLowerCase()));
  if (idx >= 0) return idx + 1;
  const m = lower.match(/(0?[1-9]|1[0-2])/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return n;
  }
  return fallbackMonth;
}

export async function parseInvoiceFile(file: File, periodYear: number, fallbackMonth: number): Promise<ParsedInvoiceRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const rows: ParsedInvoiceRow[] = [];
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const month = sheetMonth(sheetName, fallbackMonth);
    const firstOfMonth = `${periodYear}-${String(month).padStart(2, '0')}-01`;
    for (const r of aoa) {
      if (!Array.isArray(r)) continue;
      const client = String(r[0] ?? '').trim();
      if (!client || SKIP_RE.test(client)) continue;
      rows.push({
        clientName: client,
        commercialName: String(r[1] ?? '').trim(),
        deliveryDate: isoDate(r[2], firstOfMonth),
        paymentDate: r[3] ? isoDate(r[3], firstOfMonth) : null,
        serviceName: (String(r[4] ?? '').trim() || 'INFORMATIQUE').toUpperCase(),
        category: String(r[5] ?? '').trim(),
        total: Math.max(0, num(r[6])),
        cost: Math.max(0, num(r[7])),
        paid: Math.max(0, num(r[11])),
        periodYear,
        periodMonth: month,
      });
    }
  }
  return rows.filter((r) => r.total > 0 || r.paid > 0 || r.cost > 0);
}

export interface ExportExtras {
  service: string;
  category: string;
  commercial: string;
  cost: number;
  gross: number;
  commission: number;
  hinov: number;
  paid: number;
  remaining: number;
}

export function exportMonthExcel(
  rows: { client: string; commercial: string; delivery: string; payment: string; ex: ExportExtras; total: number }[],
  totals: { total: number; cost: number; gross: number; commission: number; hinov: number; paid: number; remaining: number },
  monthLabel: string,
  year: number,
) {
  const headers = ['CLIENT/AFFAIRES', 'COMMERCIAL', 'DATE LIVR.', 'DATE PAIEM.', 'SERVICE', 'CATÉGORIE',
    'TOTAL À PAYER', 'MONTANT UTILISÉ', 'MARGE BRUTE', 'PRIME 10%', 'MARGE HINOV', 'TOTAL PAYÉ', 'RESTE À PAYER'];
  const aoa: (string | number)[][] = [headers];
  for (const r of rows) {
    aoa.push([r.client, r.commercial, r.delivery, r.payment, r.ex.service, r.ex.category,
      r.total, r.ex.cost, r.ex.gross, r.ex.commission, r.ex.hinov, r.ex.paid, r.ex.remaining]);
  }
  aoa.push(['TOTAL DU MOIS', '', '', '', '', '', totals.total, totals.cost, totals.gross,
    totals.commission, totals.hinov, totals.paid, totals.remaining]);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [28, 20, 13, 13, 18, 16, 16, 16, 14, 12, 14, 14, 14].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, monthLabel.slice(0, 31) || 'Mois');
  XLSX.writeFile(wb, `SUIVI_FACTURES_CLIENTS_${monthLabel.toUpperCase().replace(/\s+/g, '_')}_${year}.xlsx`);
}

export type { InvoiceWithPaid };
