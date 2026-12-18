import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface DashboardStats {
  clients: number;
  devis: number;
  montantDevis: number;
  facturesClients: number;
  montantFactureClients: number;
  montantEncaisse: number;
  resteARecevoir: number;
  facturesClientsEnRetard: number;
  fournisseurs: number;
  facturesFournisseurs: number;
  montantFournisseurs: number;
  montantRegle: number;
  soldeAPayer: number;
  facturesFournisseursEnRetard: number;
  prestationsActives: number;
  documents: number;
}

const EMPTY: DashboardStats = {
  clients: 0, devis: 0, montantDevis: 0,
  facturesClients: 0, montantFactureClients: 0, montantEncaisse: 0, resteARecevoir: 0, facturesClientsEnRetard: 0,
  fournisseurs: 0, facturesFournisseurs: 0, montantFournisseurs: 0, montantRegle: 0, soldeAPayer: 0, facturesFournisseursEnRetard: 0,
  prestationsActives: 0, documents: 0,
};

export async function getDashboardStats(): Promise<DashboardStats> {
  if (!isSupabaseConfigured) return EMPTY;
  const today = new Date().toISOString().slice(0, 10);
  const [c, q, f, p, s, sf, sp, srv, docs] = await Promise.all([
    supabase.from('clients').select('id', { count: 'exact', head: true }),
    supabase.from('quotes').select('total'),
    supabase.from('client_invoices').select('id,total,due_date,status'),
    supabase.from('client_invoice_payments').select('amount').is('cancelled_at', null),
    supabase.from('suppliers').select('id', { count: 'exact', head: true }),
    supabase.from('supplier_invoices').select('id,total,due_date,status'),
    supabase.from('supplier_invoice_payments').select('amount').is('cancelled_at', null),
    supabase.from('services').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('documents').select('id', { count: 'exact', head: true }),
  ]);
  const err = c.error ?? q.error ?? f.error ?? p.error ?? s.error ?? sf.error ?? sp.error ?? srv.error ?? docs.error;
  if (err) throw new Error('Erreur lecture dashboard');
  const fc = ((f.data ?? []) as { id: string; total: number; due_date: string | null; status: string }[]);
  const ff = ((sf.data ?? []) as { id: string; total: number; due_date: string | null; status: string }[]);
  const encaisse = ((p.data ?? []) as { amount: number }[]).reduce((x, r) => x + Number(r.amount), 0);
  const regle = ((sp.data ?? []) as { amount: number }[]).reduce((x, r) => x + Number(r.amount), 0);
  const mFact = fc.filter((x) => x.status !== 'annulee').reduce((x, r) => x + Number(r.total), 0);
  const mFour = ff.filter((x) => x.status !== 'annulee').reduce((x, r) => x + Number(r.total), 0);
  const retC = fc.filter((x) => x.status !== 'payee' && x.status !== 'annulee' && x.due_date && x.due_date < today).length;
  const retF = ff.filter((x) => x.status !== 'payee' && x.status !== 'annulee' && x.due_date && x.due_date < today).length;
  return {
    clients: c.count ?? 0,
    devis: (q.data ?? []).length,
    montantDevis: ((q.data ?? []) as { total: number }[]).reduce((x, r) => x + Number(r.total), 0),
    facturesClients: fc.length, montantFactureClients: mFact, montantEncaisse: encaisse,
    resteARecevoir: Math.max(0, mFact - encaisse), facturesClientsEnRetard: retC,
    fournisseurs: s.count ?? 0, facturesFournisseurs: ff.length, montantFournisseurs: mFour,
    montantRegle: regle, soldeAPayer: Math.max(0, mFour - regle), facturesFournisseursEnRetard: retF,
    prestationsActives: srv.count ?? 0, documents: docs.count ?? 0,
  };
}
