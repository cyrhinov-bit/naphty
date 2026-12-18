import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Supplier } from '../types/database';

export async function listSuppliers(search = ''): Promise<Supplier[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('suppliers').select('*').order('created_at', { ascending: false }).limit(200);
  if (search) q = q.or(`name.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Supplier[];
}

export async function getSupplier(id: string) {
  const { data, error } = await supabase.from('suppliers').select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  const { data: inv } = await supabase.from('supplier_invoices').select('id,total').eq('supplier_id', id);
  const ids = ((inv ?? []) as { id: string }[]).map((r) => r.id);
  let regle = 0;
  if (ids.length) {
    const { data: pays } = await supabase.from('supplier_invoice_payments').select('amount').in('invoice_id', ids).is('cancelled_at', null);
    regle = ((pays ?? []) as { amount: number }[]).reduce((s, r) => s + Number(r.amount), 0);
  }
  const facture = ((inv ?? []) as { total: number }[]).reduce((s, r) => s + Number(r.total), 0);
  return { supplier: data as Supplier, totalFacture: facture, totalRegle: regle, solde: Math.max(0, facture - regle), factures: (inv ?? []).length };
}

export async function saveSupplier(payload: Partial<Supplier> & { name: string }, id?: string) {
  if (id) {
    const { error } = await supabase.from('suppliers').update(payload).eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('suppliers').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function deleteSupplier(id: string) {
  const { error } = await supabase.from('suppliers').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
