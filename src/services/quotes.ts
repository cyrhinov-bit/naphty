import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Quote, QuoteItem, QuoteStatus } from '../types/database';

export async function listQuotes(opts: { search?: string; status?: string } = {}): Promise<Quote[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase
    .from('quotes')
    .select('*, clients(id,name,company_name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (opts.status) q = q.eq('status', opts.status);
  if (opts.search)
    q = q.or(`quote_number.ilike.%${opts.search}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Quote[];
}

export async function getQuote(id: string): Promise<{ quote: Quote; items: QuoteItem[] }> {
  const { data, error } = await supabase.from('quotes').select('*, clients(id,name,company_name)').eq('id', id).single();
  if (error) throw new Error(error.message);
  const { data: items, error: e2 } = await supabase.from('quote_items').select('*').eq('quote_id', id);
  if (e2) throw new Error(e2.message);
  return { quote: data as Quote, items: (items ?? []) as QuoteItem[] };
}

export async function setQuoteStatus(id: string, status: QuoteStatus) {
  const { error } = await supabase.from('quotes').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteQuote(id: string) {
  const { error } = await supabase.from('quotes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function duplicateQuote(id: string, newNumber: string) {
  const { quote, items } = await getQuote(id);
  const { data, error } = await supabase.from('quotes').insert({
    quote_number: newNumber, client_id: quote.client_id, quote_date: new Date().toISOString().slice(0, 10),
    valid_until: quote.valid_until, status: 'brouillon', subtotal: quote.subtotal,
    discount: quote.discount, tax: quote.tax, total: quote.total, payment_terms: quote.payment_terms, notes: quote.notes,
  }).select('id').single();
  if (error) throw new Error(error.message);
  const nid = (data as { id: string }).id;
  if (items.length) {
    const { error: e2 } = await supabase.from('quote_items').insert(items.map((it) => ({
      quote_id: nid, service_id: it.service_id, description: it.description, quantity: it.quantity,
      unit: it.unit, unit_price: it.unit_price, discount: it.discount, tax_rate: it.tax_rate, total: it.total,
    })));
    if (e2) throw new Error(e2.message);
  }
  return nid;
}

export interface QuoteFormItem {
  service_id?: string | null;
  description: string;
  quantity: number;
  unit?: string;
  unit_price: number;
  discount: number;
  tax_rate?: number;
}

export interface QuoteFullItem {
  service_id?: string | null;
  description: string;
  quantity: number;
  unit?: string;
  unit_price: number;
  /** Remise ligne en MONTANT (calculée depuis le % côté front : round(q*pu*taux/100)). */
  discount: number;
  tax_rate?: number;
}

export interface QuoteFullHeader {
  client_id: string;
  quote_number: string;
  quote_date: string;
  valid_until: string | null;
  /** Montant brut avant remise globale. */
  subtotal: number;
  /** Montant de la remise globale (calculé depuis le % côté front). */
  discount: number;
  tax: number;
  total: number;
  payment_terms: string | null;
  notes: string | null;
  status?: QuoteStatus;
}

/** Création avec remise globale + TVA (le front fige déjà les montants). */
export async function createQuoteFull(header: QuoteFullHeader, items: QuoteFullItem[]): Promise<string> {
  const { data, error } = await supabase
    .from('quotes')
    .insert({ ...header, status: header.status ?? 'brouillon' })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const id = (data as { id: string }).id;
  if (items.length) {
    const rows = items.map((it) => ({
      quote_id: id,
      service_id: it.service_id ?? null,
      description: it.description,
      quantity: it.quantity,
      unit: it.unit ?? 'forfait',
      unit_price: it.unit_price,
      discount: it.discount ?? 0,
      tax_rate: it.tax_rate ?? 0,
      total: Math.max(0, it.quantity * it.unit_price - (it.discount ?? 0)),
    }));
    const { error: e2 } = await supabase.from('quote_items').insert(rows);
    if (e2) throw new Error(e2.message);
  }
  return id;
}

/** Mise à jour en-tête + remplacement des lignes (instantané tarifaire conservé). */
export async function updateQuoteFull(id: string, header: QuoteFullHeader, items: QuoteFullItem[]) {
  const { error } = await supabase.from('quotes').update({ ...header }).eq('id', id);
  if (error) throw new Error(error.message);
  const { error: eDel } = await supabase.from('quote_items').delete().eq('quote_id', id);
  if (eDel) throw new Error(eDel.message);
  if (items.length) {
    const rows = items.map((it) => ({
      quote_id: id,
      service_id: it.service_id ?? null,
      description: it.description,
      quantity: it.quantity,
      unit: it.unit ?? 'forfait',
      unit_price: it.unit_price,
      discount: it.discount ?? 0,
      tax_rate: it.tax_rate ?? 0,
      total: Math.max(0, it.quantity * it.unit_price - (it.discount ?? 0)),
    }));
    const { error: e2 } = await supabase.from('quote_items').insert(rows);
    if (e2) throw new Error(e2.message);
  }
}

export async function createQuote(
  header: Partial<Quote> & { client_id: string; quote_number: string; quote_date: string },
  items: QuoteFormItem[],
  taxRate: number,
) {
  // Instantané tarifaire : on fige désignation/unité/PU/remise au moment de la création.
  const subtotal = items.reduce((s, it) => s + it.quantity * it.unit_price - (it.discount ?? 0), 0);
  const tax = (subtotal * taxRate) / 100;
  const total = subtotal + tax;
  const { data, error } = await supabase
    .from('quotes')
    .insert({ ...header, subtotal, discount: 0, tax, total, status: header.status ?? 'brouillon' })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  if (items.length) {
    const rows = items.map((it) => ({
      quote_id: (data as { id: string }).id,
      service_id: it.service_id ?? null,
      description: it.description,
      quantity: it.quantity,
      unit: it.unit ?? 'forfait',
      unit_price: it.unit_price,
      discount: it.discount ?? 0,
      tax_rate: it.tax_rate ?? taxRate,
      total: it.quantity * it.unit_price - (it.discount ?? 0),
    }));
    const { error: e2 } = await supabase.from('quote_items').insert(rows);
    if (e2) throw new Error(e2.message);
  }
}
