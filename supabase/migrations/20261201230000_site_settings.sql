-- =====================================================================
--  TAMPILAN WEBSITE TOKO (editor landing page)
--
--  * draft     : yang sedang diedit owner (hanya admin toko / service role).
--  * published : yang tampil ke pelanggan (boleh dibaca publik).
--  Isi JSON divalidasi di aplikasi (lib/site.ts -> parseSite); toko tanpa
--  baris = tampilan bawaan (template Neon).
-- =====================================================================

create table public.site_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  draft jsonb not null default '{}'::jsonb check (jsonb_typeof(draft) = 'object' and pg_column_size(draft) < 200000),
  published jsonb not null default '{}'::jsonb
    check (jsonb_typeof(published) = 'object' and pg_column_size(published) < 200000),
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create trigger site_settings_updated before update on public.site_settings
  for each row execute function public.tg_set_updated_at();

alter table public.site_settings enable row level security;
create policy site_settings_read on public.site_settings for select to anon, authenticated using (true);

-- Draft tidak ikut terbaca publik: hak SELECT per kolom.
revoke all on public.site_settings from anon, authenticated;
grant select (tenant_id, published, published_at) on public.site_settings to anon, authenticated;
grant all on public.site_settings to service_role;

notify pgrst, 'reload schema';
