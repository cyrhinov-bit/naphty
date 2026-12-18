import jsPDF from 'jspdf';
import { drawPdfHeader, ensurePdfHeader } from '../lib/pdfHeader';
import type { Quote, QuoteItem, ClientInvoice, Settings, Client } from '../types/database';
import { formatCurrency, formatDate } from './format';

/* ------------------------------------------------------------------ */
/* Helpers génériques                                                   */
/* ------------------------------------------------------------------ */

function companyHeader(doc: jsPDF, s: Settings | null, title: string, number: string) {
  const headerBottom = drawPdfHeader(doc, 14, 8, 150, 34);
  if (headerBottom !== null) {
    doc.setFontSize(14);
    doc.text(`${title} ${number}`, 14, headerBottom + 10);
    return headerBottom + 18;
  }
  doc.setFontSize(20);
  doc.text(s?.company_name ?? 'Naphty Service', 14, 18);
  doc.setFontSize(9);
  const lines = [s?.address, [s?.phone, s?.whatsapp].filter(Boolean).join(' / '), [s?.email, s?.website].filter(Boolean).join(' — '), [s?.rccm, s?.tax_number].filter(Boolean).join(' / ')]
    .filter(Boolean) as string[];
  let y = 24;
  for (const l of lines) { doc.text(l, 14, y); y += 4; }
  doc.setFontSize(14);
  doc.text(`${title} ${number}`, 14, y + 4);
  return y + 12;
}

export function printQuotePDF(quote: Quote, items: QuoteItem[], settings: Settings | null = null) {
  // Compat : ancienne signature conservée (QuoteDetail). Délègue au générateur riche.
  void generateQuotePdf(quote, (quote.clients as unknown as Client | undefined) ?? null, items, settings, {})
    .then((doc) => doc.save(`${quote.quote_number}.pdf`));
}

export async function printClientInvoicePDF(invoice: ClientInvoice, paye: number, settings: Settings | null = null) {
  await ensurePdfHeader();
  const doc = new jsPDF();
  let y = companyHeader(doc, settings, 'Facture', invoice.invoice_number);
  doc.setFontSize(10);
  doc.text(`Date : ${formatDate(invoice.invoice_date)}   Echeance : ${formatDate(invoice.due_date)}`, 14, y); y += 6;
  doc.text(`Client : ${(invoice.clients as { company_name?: string | null; name?: string } | undefined)?.company_name ?? (invoice.clients as { name?: string } | undefined)?.name ?? ''}`, 14, y); y += 6;
  doc.text(`Designation : ${invoice.description ?? '-'}`, 14, y); y += 6;
  doc.text(`HT : ${formatCurrency(invoice.subtotal, settings?.currency)}   TVA : ${formatCurrency(invoice.tax, settings?.currency)}   TTC : ${formatCurrency(invoice.total, settings?.currency)}`, 14, y); y += 6;
  doc.text(`Paye : ${formatCurrency(paye, settings?.currency)}   Reste : ${formatCurrency(Math.max(0, invoice.total - paye), settings?.currency)}`, 14, y);
  doc.save(`${invoice.invoice_number}.pdf`);
}

// Compat
export const printInvoicePDF = printClientInvoicePDF;

/* ------------------------------------------------------------------ */
/* Générateur PDF devis — 3 styles, A4 portrait, marge 16 mm            */
/*                                                                     */
/* ADAPTATIONS au module devis (le schéma quotes/quote_items/settings   */
/* ne porte ni accentColor, ni style, ni signataire, ni objet) :        */
/* - accentColor / visualStyle / signerName / signerRole / subject /    */
/*   logoBase64 transitent par QuotePdfOptions (écran + brouillon,      */
/*   jamais persistés) ;                                               */
/* - client résolu depuis quote.clients ou passé explicitement ;        */
/* - montants lus depuis quote (subtotal/brut, discount/remise          */
/*   globale, tax, total) + lignes (discount = montant).                */
/* ------------------------------------------------------------------ */

export type QuoteVisualStyle = 'Classique' | 'Moderne' | 'Minimaliste';

export interface QuotePdfOptions {
  subject?: string;
  globalDiscountRate?: number;
  accentColor?: string;
  visualStyle?: QuoteVisualStyle;
  signerName?: string;
  signerRole?: string;
  /** Image d'en-tête (base64 dataURL). Prioritaire sur entete.png. */
  logoBase64?: string | null;
}

type RGB = [number, number, number];

function hexToRgb(hex: string, fallback: RGB = [0, 150, 136]): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  if (!m) return fallback;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Mélange une couleur avec du blanc (t = 0 → couleur pure, t = 1 → blanc). */
function mixWhite(c: RGB, t: number): RGB {
  return [Math.round(c[0] + (255 - c[0]) * t), Math.round(c[1] + (255 - c[1]) * t), Math.round(c[2] + (255 - c[2]) * t)];
}

/** Date FR "12 janvier 2026" (retombe sur formatDate si invalide). */
export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return formatDate(iso);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Montant fr-FR + devise (FCFA par défaut). */
export function formatMontant(n: number, currency = 'FCFA'): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(Number(n) || 0))} ${currency}`;
}

async function urlToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(typeof r.result === 'string' ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  return 'JPEG';
}

/**
 * Construit le PDF du devis (A4 portrait, marges 16 mm).
 * Largeur utile 178 mm — tableau : 82 | 22 | 28 | 18 | 28.
 * Ne fait apparaître NI coût NI marge (données internes écran uniquement).
 */
export async function generateQuotePdf(
  quote: Quote,
  client: Client | null | undefined,
  items: QuoteItem[],
  settings: Settings | null,
  opts: QuotePdfOptions = {},
): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const M = 16; // marge
  const W = 178; // largeur utile (210 - 2*16)
  const PAGE_H = 297;
  const accent: RGB = hexToRgb(opts.accentColor || '#009688');
  const accentLight = mixWhite(accent, 0.85);
  const accentSoft = mixWhite(accent, 0.92);
  const dark: RGB = [30, 34, 42];
  const muted: RGB = [110, 116, 128];
  const neutralLight: RGB = [246, 248, 250];
  const style: QuoteVisualStyle = opts.visualStyle ?? 'Classique';
  const currency = settings?.currency ?? 'FCFA';
  const band: RGB = style === 'Minimaliste' ? ([17, 17, 17] as RGB) : accent;

  // En-tête : option explicite > entete.png > settings.logo_url (bucket logos) > bandeau texte.
  let y = M;
  let logo: string | null = opts.logoBase64 ?? null;
  let headerBottom: number | null = null;
  if (!logo) {
    await ensurePdfHeader();
    headerBottom = drawPdfHeader(doc, M, 8, 150, 34);
    if (headerBottom !== null) y = headerBottom + 6;
    else if (settings?.logo_url) logo = await urlToDataUrl(settings.logo_url);
  }

  if (logo) {
    // Bannière image pleine largeur (34 mm), contenu repris à y = 48 mm.
    try {
      doc.addImage(logo, detectImageFormat(logo), M, 8, W, 34, undefined, 'FAST');
      y = 48;
    } catch {
      logo = null;
    }
  }

  if (!logo && headerBottom === null) {
    if (style === 'Classique') {
      // Bande accent 36 mm + sous-ligne.
      doc.setFillColor(...band);
      doc.rect(0, 0, 210, 36, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(settings?.company_name ?? 'Naphty Service', M, 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const head = [settings?.address, [settings?.phone, settings?.whatsapp].filter(Boolean).join(' / '),
        [settings?.email, settings?.website].filter(Boolean).join(' — ')].filter(Boolean).join('  •  ');
      if (head) doc.text(head.slice(0, 140), M, 18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text(`DEVIS  ${quote.quote_number}`, M, 29);
      doc.setFillColor(...band);
      doc.rect(M, 38.5, W, 1, 'F');
      y = 45;
    } else if (style === 'Moderne') {
      // Bande 38 mm : société à gauche / bloc DEVIS à droite (blanc).
      doc.setFillColor(...band);
      doc.rect(0, 0, 210, 38, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(settings?.company_name ?? 'Naphty Service', M, 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const lines = [settings?.address, [settings?.phone, settings?.email].filter(Boolean).join('  •  ')].filter(Boolean) as string[];
      lines.slice(0, 2).forEach((l, i) => doc.text(l.slice(0, 90), M, 18 + i * 4.5));
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text('DEVIS', 210 - M, 14, { align: 'right' });
      doc.setFontSize(10);
      doc.text(quote.quote_number, 210 - M, 21, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Émis le ${formatDateFr(quote.quote_date)}  •  Valide jusqu'au ${formatDateFr(quote.valid_until)}`, 210 - M, 27, { align: 'right' });
      y = 44;
    } else {
      // Minimaliste N&B + ligne séparatrice.
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(settings?.company_name ?? 'Naphty Service', M, y + 2);
      doc.setFontSize(20);
      doc.text(`Devis ${quote.quote_number}`, M, y + 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Émis le ${formatDateFr(quote.quote_date)}  •  Valide jusqu'au ${formatDateFr(quote.valid_until)}`, M, y + 18);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.6);
      doc.line(M, y + 22, M + W, y + 22);
      y += 28;
    }
  } else if (style === 'Minimaliste') {
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(`Devis ${quote.quote_number}`, M, y + 6);
  } else {
    doc.setTextColor(...band);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text(`DEVIS  ${quote.quote_number}`, M, y + 6);
  }
  if (logo || headerBottom !== null) y += 12;

  const labelColor: RGB = style === 'Minimaliste' ? ([0, 0, 0] as RGB) : accent;

  // 2 cartes 85 mm : destinataire / références devis.
  const cardH = 34;
  const ensure = (need: number) => { if (y + need > PAGE_H - 20) { doc.addPage(); y = M; } };
  ensure(cardH + 6);
  const cardY = y;
  doc.setFillColor(...(style === 'Minimaliste' ? neutralLight : accentSoft));
  doc.roundedRect(M, cardY, 85, cardH, 1.5, 1.5, 'F');
  doc.roundedRect(M + 85 + 8, cardY, 85, cardH, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...labelColor);
  doc.text('DESTINATAIRE', M + 4, cardY + 6);
  doc.setTextColor(...dark);
  doc.setFontSize(10);
  const cName = client?.company_name || client?.name || '—';
  doc.text(cName.slice(0, 42), M + 4, cardY + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...muted);
  let cy = cardY + 17;
  if (client?.contact_name) { doc.text(`Attn : ${client.contact_name}`.slice(0, 44), M + 4, cy); cy += 4.2; }
  const tel = [client?.phone, client?.email].filter(Boolean).join('  •  ');
  if (tel) { doc.text(tel.slice(0, 46), M + 4, cy); cy += 4.2; }
  if (client?.address) { doc.text(client.address.slice(0, 46), M + 4, cy); }

  const rx = M + 85 + 8 + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...labelColor);
  doc.text(`DEVIS ${quote.quote_number}`, rx, cardY + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...dark);
  doc.text(`Date : ${formatDateFr(quote.quote_date)}`, rx, cardY + 12);
  doc.text(`Validité : ${formatDateFr(quote.valid_until)}`, rx, cardY + 16.5);
  const subject = (opts.subject ?? '').trim();
  if (subject) {
    const wrapped = doc.splitTextToSize(`Objet : ${subject}`, 77);
    doc.text(wrapped.slice(0, 3), rx, cardY + 21);
  }
  y = cardY + cardH + 6;

  // Tableau articles — largeurs 82 | 22 | 28 | 18 | 28 (= 178).
  const cols = [
    { title: 'Description', w: 82 },
    { title: 'Qté', w: 22 },
    { title: 'P.U.', w: 28 },
    { title: 'Remise', w: 18 },
    { title: 'Total', w: 28 },
  ];
  const drawTableHead = (yy: number) => {
    doc.setFillColor(...band);
    let xx = M;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    const hh = 8;
    for (const c of cols) { doc.rect(xx, yy, c.w, hh, 'F'); xx += c.w; }
    xx = M;
    for (const c of cols) {
      const align = c.title === 'Description' ? 'left' : 'center';
      doc.text(c.title, align === 'left' ? xx + 2 : xx + c.w / 2, yy + 5.5, { align });
      xx += c.w;
    }
    return yy + hh;
  };

  ensure(14);
  y = drawTableHead(y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...dark);

  items.forEach((it, idx) => {
    const descLines = doc.splitTextToSize(it.description || '—', 78) as string[];
    const rh = Math.max(8, descLines.length * 4.6 + 3.4);
    if (y + rh > PAGE_H - 24) { doc.addPage(); y = M; y = drawTableHead(y); }
    if (idx % 2 === 1) { doc.setFillColor(...neutralLight); doc.rect(M, y, W, rh, 'F'); }
    doc.setDrawColor(220, 224, 228);
    doc.setLineWidth(0.2);
    doc.rect(M, y, W, rh);
    let xx = M;
    const qty = Number(it.quantity);
    const pu = Number(it.unit_price);
    const brut = qty * pu;
    const remisePct = brut > 0 ? Math.round((Number(it.discount) / brut) * 100) : 0;
    const cells = [
      { v: descLines, w: cols[0].w, align: 'left' as const },
      { v: [`${qty} ${it.unit ?? ''}`.trim()], w: cols[1].w, align: 'center' as const },
      { v: [formatMontant(pu, currency)], w: cols[2].w, align: 'right' as const },
      { v: [remisePct > 0 ? `-${remisePct} %` : '—'], w: cols[3].w, align: 'center' as const },
      { v: [formatMontant(Number(it.total), currency)], w: cols[4].w, align: 'right' as const },
    ];
    for (const c of cells) {
      if (c.align === 'left') doc.text(c.v, xx + 2, y + 5.5);
      else if (c.align === 'center') doc.text(c.v, xx + c.w / 2, y + 5.5, { align: 'center' });
      else { doc.setFont('helvetica', 'bold'); doc.text(c.v, xx + c.w - 2, y + 5.5, { align: 'right' }); doc.setFont('helvetica', 'normal'); }
      // Séparateurs verticaux.
      doc.line(xx, y, xx, y + rh);
      xx += c.w;
    }
    doc.line(xx, y, xx, y + rh);
    y += rh;
  });

  // Bas : totaux + conditions + signature.
  ensure(60);
  y += 4;
  const gross = Number(quote.subtotal) || 0;
  const gRate = opts.globalDiscountRate ?? (gross > 0 ? (Number(quote.discount) / gross) * 100 : 0);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...muted);
  doc.text(`Sous-total brut : ${formatMontant(gross, currency)}`, M + W, y, { align: 'right' });
  y += 5;
  if (Number(quote.discount) > 0) {
    doc.text(`Remise globale : -${formatMontant(Number(quote.discount), currency)} (${Math.round(gRate * 10) / 10} %)`, M + W, y, { align: 'right' });
    y += 5;
  }
  if (Number(quote.tax) > 0) {
    doc.text(`TVA : ${formatMontant(Number(quote.tax), currency)}`, M + W, y, { align: 'right' });
    y += 5;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...(style === 'Minimaliste' ? dark : band));
  doc.text(`Total net : ${formatMontant(Number(quote.total), currency)}`, M + W, y + 2, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...dark);
  if (quote.payment_terms) {
    const pt = doc.splitTextToSize(`Conditions de règlement : ${quote.payment_terms}`, W) as string[];
    ensure(pt.length * 4.5 + 4);
    doc.text(pt, M, y);
    y += pt.length * 4.5 + 2;
  }
  if (quote.notes) {
    const nt = doc.splitTextToSize(`Notes : ${quote.notes}`, W) as string[];
    ensure(nt.length * 4.5 + 4);
    doc.setTextColor(...muted);
    doc.text(nt, M, y);
    y += nt.length * 4.5 + 2;
  }

  // Signataire.
  const signer = (opts.signerName ?? '').trim() || 'Naphty Service';
  const signerRole = (opts.signerRole ?? '').trim();
  ensure(26);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...dark);
  doc.text(signer.slice(0, 60), M + W, y, { align: 'right' });
  if (signerRole) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...muted);
    doc.text(signerRole.slice(0, 60), M + W, y + 4.5, { align: 'right' });
  }
  doc.setDrawColor(...muted);
  doc.setLineWidth(0.3);
  doc.line(M + W - 70, y + 12, M + W, y + 12);
  doc.setFontSize(7.5);
  doc.text('Signature', M + W, y + 16, { align: 'right' });

  // Footer société + pagination sur chaque page.
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...muted);
    const foot = [settings?.address, settings?.rccm ? `RCCM : ${settings.rccm}` : null,
      settings?.tax_number ? `IFU : ${settings.tax_number}` : null,
      [settings?.phone, settings?.email].filter(Boolean).join('  •  ')].filter(Boolean).join('  —  ');
    if (foot) doc.text(foot.slice(0, 160), 105, PAGE_H - 10, { align: 'center' });
    doc.text(`Page ${p} / ${pages}`, M + W, PAGE_H - 10, { align: 'right' });
    void accentLight;
  }

  return doc;
}

/** Télécharge le PDF du devis (nom = numéro). */
export async function saveQuotePdf(
  quote: Quote,
  client: Client | null | undefined,
  items: QuoteItem[],
  settings: Settings | null,
  opts: QuotePdfOptions = {},
): Promise<void> {
  const doc = await generateQuotePdf(quote, client, items, settings, opts);
  doc.save(`${quote.quote_number || 'devis'}.pdf`);
}

/** Retourne une URL blob pour prévisualisation (penser à URL.revokeObjectURL). */
export async function previewQuotePdfUrl(
  quote: Quote,
  client: Client | null | undefined,
  items: QuoteItem[],
  settings: Settings | null,
  opts: QuotePdfOptions = {},
): Promise<string> {
  const doc = await generateQuotePdf(quote, client, items, settings, opts);
  return doc.output('bloburl').toString();
}
