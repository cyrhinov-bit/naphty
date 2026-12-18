-- LOGIC CRM — migration 0001 : schéma complet
-- Règle ABSOLUE : aucune colonne quote_id dans client_invoices.
-- Monnaie en NUMERIC(14,2) (pas de float).
-- Production démarre vide (aucun seed métier) ; seule la ligne settings par défaut est créée.

create extension if not exists "pgcrypto";

-- ---------- utilitaires ----------
create or replace function logic_set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create or replace function logic_derive_year_month()
returns trigger language plpgsql as $$
begin
  new.invoice_year := extract(year from new.invoice_date)::int;
  new.invoice_month := extract(month from new.invoice_date)::int;
  return new;
end $$;

-- ---------- profils & paramètres ----------
create table profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  full_name text,
  role text not null default 'USER' check (role in ('ADMIN','USER')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_profiles_user on profiles(user_id);

create table settings (
  id uuid primary key default gen_random_uuid(),
  company_name text not null default 'LOGIC',
  logo_url text,
  address text, phone text, whatsapp text, email text, website text,
  rccm text, tax_number text,
  currency text not null default 'FCFA',
  tax_rate numeric(5,2) not null default 18 check (tax_rate >= 0),
  payment_terms text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into settings (company_name, currency, tax_rate) values ('LOGIC','FCFA',18);

-- ---------- clients / fournisseurs ----------
create table clients (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'entreprise' check (type in ('particulier','entreprise')),
  name text not null,
  company_name text, contact_name text,
  phone text, whatsapp text, email text,
  address text, city text, country text,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_clients_name on clients(name);
create index idx_clients_company on clients(company_name);
create index idx_clients_phone on clients(phone);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  phone text, whatsapp text, email text,
  address text, city text, country text,
  tax_id text,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_suppliers_name on suppliers(name);

-- ---------- catalogue prestations ----------
create table services (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text,
  description text,
  unit text not null default 'forfait',
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0),
  is_active boolean not null default true,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_services_code on services(code);
create index idx_services_name on services(name);
create index idx_services_active on services(is_active);

-- ---------- devis (indépendants des factures) ----------
create table quotes (
  id uuid primary key default gen_random_uuid(),
  quote_number text not null unique,
  client_id uuid not null references clients(id) on delete restrict,
  quote_date date not null,
  valid_until date,
  status text not null default 'brouillon'
    check (status in ('brouillon','envoye','accepte','refuse','expire','annule')),
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  tax numeric(14,2) not null default 0 check (tax >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  payment_terms text, notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_quotes_client on quotes(client_id);
create index idx_quotes_status on quotes(status);
create index idx_quotes_number on quotes(quote_number);
create index idx_quotes_date on quotes(quote_date);

-- Lignes de devis : instantané tarifaire (service_id nullable, SET NULL → anciens devis intacts)
create table quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references quotes(id) on delete cascade,
  service_id uuid references services(id) on delete set null,
  description text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit text not null default 'forfait',
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0),
  total numeric(14,2) not null check (total >= 0),
  created_at timestamptz not null default now()
);
create index idx_quote_items_quote on quote_items(quote_id);

-- ---------- factures clients (SANS quote_id — indépendance absolue) ----------
create table client_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  client_id uuid not null references clients(id) on delete restrict,
  invoice_date date not null,
  invoice_year int not null,
  invoice_month int not null check (invoice_month between 1 and 12),
  due_date date,
  description text,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax numeric(14,2) not null default 0 check (tax >= 0),
  total numeric(14,2) not null check (total >= 0),
  status text not null default 'a_payer'
    check (status in ('a_payer','partiellement_payee','payee','en_retard','annulee')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_ci_client on client_invoices(client_id);
create index idx_ci_year_month on client_invoices(invoice_year, invoice_month);
create index idx_ci_status on client_invoices(status);
create index idx_ci_number on client_invoices(invoice_number);
create trigger trg_ci_year_month before insert or update of invoice_date on client_invoices
  for each row execute function logic_derive_year_month();

create table client_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references client_invoices(id) on delete cascade,
  payment_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text,
  reference text,
  notes text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_cip_invoice on client_invoice_payments(invoice_id);

-- ---------- factures fournisseurs ----------
create table supplier_invoices (
  id uuid primary key default gen_random_uuid(),
  internal_number text not null unique,
  supplier_number text,
  supplier_id uuid not null references suppliers(id) on delete restrict,
  invoice_date date not null,
  invoice_year int not null,
  invoice_month int not null check (invoice_month between 1 and 12),
  due_date date,
  description text,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax numeric(14,2) not null default 0 check (tax >= 0),
  total numeric(14,2) not null check (total >= 0),
  status text not null default 'a_payer'
    check (status in ('a_payer','partiellement_payee','payee','en_retard','annulee')),
  document_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_si_supplier on supplier_invoices(supplier_id);
create index idx_si_year_month on supplier_invoices(invoice_year, invoice_month);
create index idx_si_status on supplier_invoices(status);
create index idx_si_internal on supplier_invoices(internal_number);
create trigger trg_si_year_month before insert or update of invoice_date on supplier_invoices
  for each row execute function logic_derive_year_month();

create table supplier_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references supplier_invoices(id) on delete cascade,
  payment_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text,
  reference text,
  notes text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_sip_invoice on supplier_invoice_payments(invoice_id);

-- ---------- documents (métadonnées ; fichiers dans Storage) ----------
create table documents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  original_filename text not null,
  storage_path text not null unique,
  mime_type text not null,
  file_size bigint not null check (file_size > 0),
  category text not null default 'general',
  description text,
  tags text[] not null default '{}',
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid,
  client_id uuid references clients(id) on delete set null,
  supplier_id uuid references suppliers(id) on delete set null,
  client_invoice_id uuid references client_invoices(id) on delete set null,
  supplier_invoice_id uuid references supplier_invoices(id) on delete set null
);
create index idx_docs_name on documents(name);
create index idx_docs_category on documents(category);
create index idx_docs_client on documents(client_id);
create index idx_docs_supplier on documents(supplier_id);
create index idx_docs_ci on documents(client_invoice_id);
create index idx_docs_si on documents(supplier_invoice_id);

-- ---------- numérotation atomique (anti-doublons concurrents) ----------
create table document_counters (
  prefix text not null,
  year int not null,
  last_number int not null default 0,
  primary key (prefix, year)
);

create or replace function next_document_number(p_prefix text, p_year int)
returns text language plpgsql as $$
declare v_last int; v_num int;
begin
  insert into document_counters(prefix, year, last_number)
  values (p_prefix, p_year, 0)
  on conflict (prefix, year) do nothing;
  update document_counters set last_number = last_number + 1
  where prefix = p_prefix and year = p_year
  returning last_number into v_last;
  v_num := v_last;
  return p_prefix || '-' || p_year || '-' || lpad(v_num::text, 4, '0');
end $$;

-- ---------- triggers updated_at ----------
create trigger trg_touch_profiles before update on profiles for each row execute function logic_set_updated_at();
create trigger trg_touch_settings before update on settings for each row execute function logic_set_updated_at();
create trigger trg_touch_clients before update on clients for each row execute function logic_set_updated_at();
create trigger trg_touch_suppliers before update on suppliers for each row execute function logic_set_updated_at();
create trigger trg_touch_services before update on services for each row execute function logic_set_updated_at();
create trigger trg_touch_quotes before update on quotes for each row execute function logic_set_updated_at();
create trigger trg_touch_ci before update on client_invoices for each row execute function logic_set_updated_at();
create trigger trg_touch_si before update on supplier_invoices for each row execute function logic_set_updated_at();
