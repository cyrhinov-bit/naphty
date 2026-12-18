import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { ClientInvoice, ClientInvoicePayment } from '../types/database';

export interface InvoiceWithPaid extends ClientInvoice {
  total_paye: number;
  reste: number;
}

const SELECT = '*, clients(id,name,company_name,phone,email)';

export async function listClientInvoices(year?: number, month?: number): Promise<InvoiceWithPaid[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('client_invoices').select(SELECT).order('invoice_date', { ascending: false }).limit(500);
  if (year) q = q.eq('invoice_year', year);
  if (month) q = q.eq('invoice_month', month);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const invoices = (data ?? []) as ClientInvoice[];
  if (!invoices.length) return [];
  const { data: pays, error: e2 } = await supabase
    .from('client_invoice_payments')
    .select('invoice_id, amount')
    .is('cancelled_at', null)
    .in('invoice_id', invoices.map((i) => i.id));
  if (e2) throw new Error(e2.message);
  const byInv = new Map<string, number>();
  for (const p of (pays ?? []) as { invoice_id: string; amount: number }[])
    byInv.set(p.invoice_id, (byInv.get(p.invoice_id) ?? 0) + Number(p.amount));
  return invoices.map((i) => {
    if (i.status === 'annulee') return { ...i, total_paye: byInv.get(i.id) ?? 0, reste: 0 };
    const paye = byInv.get(i.id) ?? 0;
    return { ...i, total_paye: paye, reste: Math.max(0, Number(i.total) - paye) };
  });
}

export async function getClientInvoice(id: string) {
  const { data, error } = await supabase
    .from('client_invoices')
    .select('*, clients(id,name,company_name,phone,email,address,city,country)')
    .eq('id', id)
    .single();
  if (error) throw new Error(error.message);
  const { data: pays, error: e2 } = await supabase
    .from('client_invoice_payments')
    .select('*')
    .eq('invoice_id', id)
    .order('payment_date');
  if (e2) throw new Error(e2.message);
  return { invoice: data as ClientInvoice, payments: (pays ?? []) as ClientInvoicePayment[] };
}

export async function createClientInvoice(payload: Partial<ClientInvoice> & { client_id: string; invoice_number: string; invoice_date: string; total: number }) {
  const d = new Date(payload.invoice_date);
  const { error } = await supabase.from('client_invoices').insert({
    ...payload,
    invoice_year: d.getFullYear(),
    invoice_month: d.getMonth() + 1,
    status: 'a_payer',
  });
  if (error) throw new Error(error.message);
}

export async function updateClientInvoice(id: string, payload: Partial<ClientInvoice>) {
  const patch: Partial<ClientInvoice> = { ...payload };
  if (payload.invoice_date) {
    const d = new Date(payload.invoice_date);
    if (!Number.isNaN(d.getTime())) {
      patch.invoice_year = d.getFullYear();
      patch.invoice_month = d.getMonth() + 1;
    }
  }
  const { error } = await supabase.from('client_invoices').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

/** Création avec statut calculé par l'appelant ; retourne l'id (utile overlay + 1er paiement). */
export async function createClientInvoiceFull(
  payload: Partial<ClientInvoice> & { client_id: string; invoice_number: string; invoice_date: string; total: number },
): Promise<string> {
  const d = new Date(payload.invoice_date);
  const { data, error } = await supabase
    .from('client_invoices')
    .insert({
      ...payload,
      invoice_year: d.getFullYear(),
      invoice_month: d.getMonth() + 1,
      status: payload.status ?? 'a_payer',
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

/** Numéros existants (boucle anti-collision côté front ; l'UNIQUE SQL tranche en conflit). */
export async function existingClientInvoiceNumbers(year: number, month: number): Promise<string[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('client_invoices')
    .select('invoice_number')
    .eq('invoice_year', year)
    .eq('invoice_month', month);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { invoice_number: string }[]).map((r) => r.invoice_number);
}
export async function updateClientInvoiceStatus(id: string, status: ClientInvoice['status']) {
  const { error } = await supabase.from('client_invoices').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}
export async function addClientPayment(payload: Partial<ClientInvoicePayment> & { invoice_id: string; amount: number; payment_date: string }) {
  if (payload.amount <= 0) throw new Error('Montant invalide (> 0 requis).');
  const { data: inv, error: e0 } = await supabase.from('client_invoices').select('id,status').eq('id', payload.invoice_id).single();
  if (e0) throw new Error(e0.message);
  if ((inv as { status: string }).status === 'annulee') throw new Error('Facture annulée : paiement interdit.');
  const { error } = await supabase.from('client_invoice_payments').insert(payload);
  if (error) throw new Error(error.message);
}

export async function cancelClientPayment(id: string) {
  const { error } = await supabase.from('client_invoice_payments').update({ cancelled_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteClientInvoice(id: string) {
  const { error } = await supabase.from('client_invoices').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function availableClientYears(): Promise<number[]> {
  if (!isSupabaseConfigured) return [new Date().getFullYear()];
  const { data, error } = await supabase.from('client_invoices').select('invoice_year').order('invoice_year', { ascending: false });
  if (error) throw new Error(error.message);
  const years = [...new Set(((data ?? []) as { invoice_year: number }[]).map((r) => r.invoice_year))];
  return years.length ? years : [new Date().getFullYear()];
}

// Compatibilité ancien nommage (invoices → client_invoices)
export const listInvoices = listClientInvoices;
export const getInvoice = getClientInvoice;
export const createInvoice = createClientInvoice;
export const addPayment = addClientPayment;
export const deleteInvoice = deleteClientInvoice;
export const availableYears = availableClientYears;
