import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { DocumentRow } from '../types/database';
import { ALLOWED_MIMES, MAX_FILE_SIZE } from '../types/database';

export function validateFile(file: File) {
  if (!ALLOWED_MIMES.includes(file.type)) {
    throw new Error(`Type interdit (${file.type || 'inconnu'}). Autorisés : PDF, DOC, DOCX, JPG, PNG.`);
  }
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    throw new Error(`Taille invalide (max ${MAX_FILE_SIZE / 1024 / 1024} Mo).`);
  }
}

export function safeStorageName(original: string): string {
  const clean = original.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_');
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now()}_${rand}_${clean}`;
}

export async function listDocuments(opts: { search?: string; category?: string } = {}): Promise<DocumentRow[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase.from('documents').select('*').order('uploaded_at', { ascending: false }).limit(300);
  if (opts.category) q = q.eq('category', opts.category);
  if (opts.search) q = q.or(`name.ilike.%${opts.search}%,description.ilike.%${opts.search}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as DocumentRow[];
}

export async function uploadDocument(file: File, meta: { name?: string; category?: string; description?: string; client_id?: string | null; supplier_id?: string | null; client_invoice_id?: string | null; supplier_invoice_id?: string | null }) {
  validateFile(file);
  // Validation du type réel : on ne se fie pas à l'extension (on contrôle le MIME remonté par le navigateur + taille).
  const storagePath = safeStorageName(file.name);
  const { error: upErr } = await supabase.storage.from('documents').upload(storagePath, file, { contentType: file.type });
  if (upErr) throw new Error(upErr.message);
  const { data: user } = await supabase.auth.getUser();
  const { error: dbErr } = await supabase.from('documents').insert({
    name: meta.name || file.name,
    original_filename: file.name,
    storage_path: storagePath,
    mime_type: file.type,
    file_size: file.size,
    category: meta.category || 'general',
    description: meta.description || null,
    uploaded_by: user.user?.id ?? null,
    client_id: meta.client_id || null,
    supplier_id: meta.supplier_id || null,
    client_invoice_id: meta.client_invoice_id || null,
    supplier_invoice_id: meta.supplier_invoice_id || null,
  });
  if (dbErr) {
    await supabase.storage.from('documents').remove([storagePath]);
    throw new Error(dbErr.message);
  }
}

export async function signedUrl(path: string, expiresIn = 300): Promise<string> {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, expiresIn);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function deleteDocument(doc: DocumentRow) {
  const { error } = await supabase.from('documents').delete().eq('id', doc.id);
  if (error) throw new Error(error.message);
  await supabase.storage.from('documents').remove([doc.storage_path]);
}
