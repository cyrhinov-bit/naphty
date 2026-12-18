export function formatCurrency(amount: number, currency = 'FCFA'): string {
  const n = Number(amount ?? 0);
  return `${new Intl.NumberFormat('fr-FR').format(n)} ${currency}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('fr-FR');
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
