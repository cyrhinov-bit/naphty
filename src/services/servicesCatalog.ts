import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Service } from '../types/database';

export async function listServices(opts: { search?: string; category?: string; activeOnly?: boolean } = {}): Promise<Service[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('services').select('*').order('name').limit(300);
  if (opts.activeOnly) q = q.eq('is_active', true);
  if (opts.category) q = q.eq('category', opts.category);
  if (opts.search) q = q.or(`code.ilike.%${opts.search}%,name.ilike.%${opts.search}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Service[];
}

export async function getService(id: string) {
  const { data, error } = await supabase.from('services').select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data as Service;
}

export async function saveService(payload: Partial<Service> & { code: string; name: string }, id?: string) {
  if ((payload.unit_price ?? 0) < 0) throw new Error('Prix unitaire invalide.');
  if (id) {
    const { error } = await supabase.from('services').update(payload).eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('services').insert({ ...payload, is_active: payload.is_active ?? true });
    if (error) throw new Error(error.message);
  }
}

export async function setServiceActive(id: string, active: boolean) {
  const { error } = await supabase.from('services').update({ is_active: active }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteService(id: string) {
  const { error } = await supabase.from('services').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function serviceCategories(): Promise<string[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('services').select('category');
  if (error) throw new Error(error.message);
  return [...new Set(((data ?? []) as { category: string | null }[]).map((r) => r.category).filter(Boolean) as string[])];
}
