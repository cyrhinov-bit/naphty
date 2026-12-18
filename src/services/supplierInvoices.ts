import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { SupplierInvoice, SupplierInvoicePayment } from '../types/database';

export interface SupplierInvoiceWithPaid extends SupplierInvoice {
  total_regle: number;
  reste: number;
}

export async function listSupplierInvoices(year?: number, month?: number): Promise<SupplierInvoiceWithPaid[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('supplier_invoices').select('*, suppliers(id,name)').order('invoice_date', { ascending: false }).limit(500);
  if (year) q = q.eq('invoice_year', year);
  if (month) q = q.eq('invoice_month', month);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as SupplierInvoice[];
  if (!rows.length) return [];
  const { data: pays, error: e2 } = await supabase.from('supplier_invoice_payments')
    .select('invoice_id, amount').is('cancelled_at', null).in('invoice_id', rows.map((r) => r.id));
  if (e2) throw new Error(e2.message);
  const by = new Map<string, number>();
  for (const p of (pays ?? []) as { invoice_id: string; amount: number }[])
    by.set(p.invoice_id, (by.get(p.invoice_id) ?? 0) + Number(p.amount));
  return rows.map((r) => {
    if (r.status === 'annulee') return { ...r, total_regle: by.get(r.id) ?? 0, reste: 0 };
    const regle = by.get(r.id) ?? 0;
    return { ...r, total_regle: regle, reste: Math.max(0, Number(r.total) - regle) };
  });
}

export async function getSupplierInvoice(id: string) {
  const { data, error } = await supabase.from('supplier_invoices').select('*, suppliers(id,name,phone,email)').eq('id', id).single();
  if (error) throw new Error(error.message);
  const { data: pays, error: e2 } = await supabase.from('supplier_invoice_payments').select('*').eq('invoice_id', id).order('payment_date');
  if (e2) throw new Error(e2.message);
  return { invoice: data as SupplierInvoice, payments: (pays ?? []) as SupplierInvoicePayment[] };
}

export async function createSupplierInvoice(payload: Partial<SupplierInvoice> & { supplier_id: string; internal_number: string; invoice_date: string; total: number }) {
  const d = new Date(payload.invoice_date);
  const { error } = await supabase.from('supplier_invoices').insert({
    ...payload, invoice_year: d.getFullYear(), invoice_month: d.getMonth() + 1, status: 'a_payer',
  });
  if (error) throw new Error(error.message);
}

export async function updateSupplierInvoiceStatus(id: string, status: SupplierInvoice['status']) {
  const { error } = await supabase.from('supplier_invoices').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function addSupplierPayment(payload: Partial<SupplierInvoicePayment> & { invoice_id: string; amount: number; payment_date: string }) {
  if (payload.amount <= 0) throw new Error('Montant invalide (> 0 requis).');
  const { data: inv, error: e0 } = await supabase.from('supplier_invoices').select('id,status').eq('id', payload.invoice_id).single();
  if (e0) throw new Error(e0.message);
  if ((inv as { status: string }).status === 'annulee') throw new Error('Facture annulée : règlement interdit.');
  const { error } = await supabase.from('supplier_invoice_payments').insert(payload);
  if (error) throw new Error(error.message);
}

export async function cancelSupplierPayment(id: string) {
  const { error } = await supabase.from('supplier_invoice_payments').update({ cancelled_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteSupplierInvoice(id: string) {
  const { error } = await supabase.from('supplier_invoices').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function availableSupplierYears(): Promise<number[]> {
  if (!isSupabaseConfigured) return [new Date().getFullYear()];
  const { data, error } = await supabase.from('supplier_invoices').select('invoice_year').order('invoice_year', { ascending: false });
  if (error) throw new Error(error.message);
  const years = [...new Set(((data ?? []) as { invoice_year: number }[]).map((r) => r.invoice_year))];
  return years.length ? years : [new Date().getFullYear()];
}
