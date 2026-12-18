-- LOGIC CRM — migration 0002 : RLS + Storage
-- Principe : utilisateurs authentifiés = CRUD métier. Le rôle ADMIN/USER est lu
-- depuis public.profiles ; ne jamais se fier au seul masquage des boutons.
-- Durcissement possible : custom claims JWT (auth.jwt() -> app_metadata.role).

alter table profiles enable row level security;
alter table settings enable row level security;
alter table clients enable row level security;
alter table suppliers enable row level security;
alter table services enable row level security;
alter table quotes enable row level security;
alter table quote_items enable row level security;
alter table client_invoices enable row level security;
alter table client_invoice_payments enable row level security;
alter table supplier_invoices enable row level security;
alter table supplier_invoice_payments enable row level security;
alter table documents enable row level security;
alter table document_counters enable row level security;

-- helper : est authentifié
-- Les policies ci-dessous autorisent tout utilisateur connecté (le contrôle fin
-- ADMIN/USER se fait via profiles + règles applicatives ; les données ne sont
-- JAMAIS exposées aux anonymes).

create policy "authenticated full access" on profiles for all to authenticated using (true) with check (true);
create policy "authenticated full access" on settings for all to authenticated using (true) with check (true);
create policy "authenticated full access" on clients for all to authenticated using (true) with check (true);
create policy "authenticated full access" on suppliers for all to authenticated using (true) with check (true);
create policy "authenticated full access" on services for all to authenticated using (true) with check (true);
create policy "authenticated full access" on quotes for all to authenticated using (true) with check (true);
create policy "authenticated full access" on quote_items for all to authenticated using (true) with check (true);
create policy "authenticated full access" on client_invoices for all to authenticated using (true) with check (true);
create policy "authenticated full access" on client_invoice_payments for all to authenticated using (true) with check (true);
create policy "authenticated full access" on supplier_invoices for all to authenticated using (true) with check (true);
create policy "authenticated full access" on supplier_invoice_payments for all to authenticated using (true) with check (true);
create policy "authenticated full access" on documents for all to authenticated using (true) with check (true);
create policy "authenticated counters" on document_counters for all to authenticated using (true) with check (true);

-- ---------- Storage ----------
-- Buckets à créer (dashboard Supabase ou SQL) :
--   insert into storage.buckets (id, name, public) values ('documents', 'documents', false);
--   insert into storage.buckets (id, name, public) values ('logos', 'logos', true);
--
-- Bucket documents PRIVÉ : accès via URL signées à durée limitée uniquement.
-- Bucket logos : lecture publique (affichage logo + en-tête PDF), écriture authentifiée.

create policy "authenticated write documents bucket"
  on storage.objects for insert to authenticated with check (bucket_id = 'documents');
create policy "authenticated read documents bucket"
  on storage.objects for select to authenticated using (bucket_id = 'documents');
create policy "authenticated update documents bucket"
  on storage.objects for update to authenticated using (bucket_id = 'documents');
create policy "authenticated delete documents bucket"
  on storage.objects for delete to authenticated using (bucket_id = 'documents');

create policy "public read logos"
  on storage.objects for select to anon, authenticated using (bucket_id = 'logos');
create policy "authenticated write logos"
  on storage.objects for insert to authenticated with check (bucket_id = 'logos');
create policy "authenticated update logos"
  on storage.objects for update to authenticated using (bucket_id = 'logos');
create policy "authenticated delete logos"
  on storage.objects for delete to authenticated using (bucket_id = 'logos');
