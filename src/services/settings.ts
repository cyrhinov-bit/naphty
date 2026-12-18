import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Settings } from '../types/database';

export async function getSettings(): Promise<Settings | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from('settings').select('*').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Settings) ?? null;
}

export async function saveSettings(id: string | undefined, payload: Partial<Settings>) {
  if (id) {
    const { error } = await supabase.from('settings').update(payload).eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('settings').insert(payload);
    if (error) throw new Error(error.message);
  }
}
