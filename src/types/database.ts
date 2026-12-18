// Types alignés sur supabase/migrations/0001_init.sql
// Règle fondamentale : client_invoices ne contient PAS quote_id (indépendance absolue devis/factures).

export type ClientType = 'particulier' | 'entreprise';
export type QuoteStatus = 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire' | 'annule';
export type InvoiceStatus =
  | 'a_payer'
  | 'partiellement_payee'
  | 'payee'
  | 'en_retard'
  | 'annulee';
export type UserRole = 'ADMIN' | 'USER';

export interface Client {
  id: string;
  type: ClientType;
  name: string;
  company_name: string | null;
  contact_name: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  notes: string | null;
  archived?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  tax_id: string | null;
  notes: string | null;
  archived?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Service {
  id: string;
  code: string;
  name: string;
  category: string | null;
  description: string | null;
  unit: string;
  unit_price: number;
  tax_rate: number;
  is_active: boolean;
  archived?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Quote {
  id: string;
  quote_number: string;
  client_id: string;
  quote_date: string;
  valid_until: string | null;
  status: QuoteStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  payment_terms: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  clients?: Pick<Client, 'id' | 'name' | 'company_name'>;
}

export interface QuoteItem {
  id: string;
  quote_id: string;
  service_id: string | null;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  discount: number;
  tax_rate: number;
  total: number;
}

// Facture client — AUCUNE colonne quote_id (indépendance structurelle).
export interface ClientInvoice {
  id: string;
  invoice_number: string;
  client_id: string;
  invoice_date: string;
  invoice_year: number;
  invoice_month: number;
  due_date: string | null;
  description: string | null;
  subtotal: number;
  tax: number;
  total: number;
  status: InvoiceStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  clients?: Pick<Client, 'id' | 'name' | 'company_name'>;
}

export interface ClientInvoicePayment {
  id: string;
  invoice_id: string;
  payment_date: string;
  amount: number;
  payment_method: string | null;
  reference: string | null;
  notes: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface SupplierInvoice {
  id: string;
  internal_number: string;
  supplier_number: string | null;
  supplier_id: string;
  invoice_date: string;
  invoice_year: number;
  invoice_month: number;
  due_date: string | null;
  description: string | null;
  subtotal: number;
  tax: number;
  total: number;
  status: InvoiceStatus;
  document_path: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  suppliers?: Pick<Supplier, 'id' | 'name'>;
}

export interface SupplierInvoicePayment {
  id: string;
  invoice_id: string;
  payment_date: string;
  amount: number;
  payment_method: string | null;
  reference: string | null;
  notes: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface DocumentRow {
  id: string;
  name: string;
  original_filename: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  category: string;
  description: string | null;
  tags: string[];
  uploaded_at: string;
  uploaded_by: string | null;
  client_id: string | null;
  supplier_id: string | null;
  client_invoice_id: string | null;
  supplier_invoice_id: string | null;
}

// Alias de compatibilité (ancien code utilisait invoices/invoice_payments)
export type Invoice = ClientInvoice;
export type InvoicePayment = ClientInvoicePayment;

export interface Profile {
  id: string;
  user_id: string;
  full_name: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Settings {
  id: string;
  company_name: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  rccm: string | null;
  tax_number: string | null;
  currency: string;
  tax_rate: number;
  payment_terms: string | null;
  created_at: string;
  updated_at: string;
}

export const QUOTE_STATUSES: QuoteStatus[] = [
  'brouillon',
  'envoye',
  'accepte',
  'refuse',
  'expire',
  'annule',
];

export const INVOICE_STATUSES: InvoiceStatus[] = [
  'a_payer',
  'partiellement_payee',
  'payee',
  'en_retard',
  'annulee',
];

export const SERVICE_UNITS = ['forfait', 'heure', 'jour', 'mois', 'unité'];

export const DOCUMENT_CATEGORIES = ['general', 'client', 'facture-client', 'fournisseur', 'facture-fournisseur', 'devis', 'autre'];

export const ALLOWED_MIME_PREFIXES = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
export const ALLOWED_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/jpg',
  'image/png',
];
export const MAX_FILE_SIZE = 15 * 1024 * 1024;

export const MOIS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];
