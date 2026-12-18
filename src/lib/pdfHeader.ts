import type { jsPDF } from 'jspdf';
// `?inline` : image embarquée en data URL, donc lisible aussi dans Electron (file://) et hors ligne.
import enteteUrl from '../assets/entete.png?inline';

interface PdfHeaderImage { dataUrl: string; ratio: number }

let headerImage: PdfHeaderImage | null = null;
let headerPromise: Promise<void> | null = null;

/** Aplatit l'image sur fond blanc et rogne les marges vides autour de l'en-tête. */
async function loadHeaderImage(): Promise<PdfHeaderImage | null> {
  const img = new Image();
  img.src = enteteUrl;
  await img.decode();

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0);

  const px = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (Math.min(px[i], px[i + 1], px[i + 2]) < 243) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;

  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d')?.drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
  return { dataUrl: out.toDataURL('image/png'), ratio: cw / ch };
}

/** Précharge (une fois) l'en-tête. À attendre avant de générer un PDF. */
export function ensurePdfHeader(): Promise<void> {
  if (!headerPromise) {
    headerPromise = loadHeaderImage()
      .then((image) => { headerImage = image; })
      .catch((e) => { console.warn('En-tête PDF illisible', e); });
  }
  return headerPromise;
}

/**
 * Dessine l'en-tête (entete.png) sans le déformer, dans la zone maxW x maxH (mm).
 * Retourne le bas de l'image en mm, ou null si l'en-tête n'est pas disponible.
 */
export function drawPdfHeader(doc: jsPDF, x: number, y: number, maxW: number, maxH: number): number | null {
  if (!headerImage) return null;
  const w = Math.min(maxW, maxH * headerImage.ratio);
  const h = w / headerImage.ratio;
  try {
    doc.addImage(headerImage.dataUrl, 'PNG', x, y, w, h, 'entete', 'FAST');
    return y + h;
  } catch {
    return null;
  }
}

// Préchargement dès l'import, pour les générateurs synchrones (rapports).
if (typeof document !== 'undefined') void ensurePdfHeader();
