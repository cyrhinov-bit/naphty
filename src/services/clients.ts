import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Client } from '../types/database';

export async function listClients(search = '', type = ''): Promise<Client[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('clients').select('*').order('created_at', { ascending: false }).limit(200);
  if (type) q = q.eq('type', type);
  if (search) q = q.or(`name.ilike.%${search}%,company_name.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Client[];
}

export async function getClient(id: string) {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from('clients').select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data as Client;
}

export async function saveClient(payload: Partial<Client> & { name: string }, id?: string) {
  if (!isSupabaseConfigured) throw new Error('Supabase non configuré');
  if (id) {
    const { error } = await supabase.from('clients').update(payload).eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('clients').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function deleteClient(id: string) {
  if (!isSupabaseConfigured) throw new Error('Supabase non configuré');
  const { error } = await supabase.from('clients').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
