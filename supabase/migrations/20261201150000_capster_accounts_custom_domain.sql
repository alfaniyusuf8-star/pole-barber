-- =====================================================================
--  1) Akun capster dibuat admin toko (account_managed = boleh di-reset
--     password-nya oleh admin toko tsb).
--  2) Domain sendiri per toko: status verifikasi.
-- =====================================================================

alter table public.tenant_members
  add column account_managed boolean not null default false;
comment on column public.tenant_members.account_managed is
  'true = akun dibuat oleh admin toko ini (Admin → Capster → Buat akun); admin boleh me-reset password-nya.';

alter table public.tenants
  add column custom_domain_verified_at timestamptz;
comment on column public.tenants.custom_domain_verified_at is
  'Terisi saat DNS domain sendiri sudah benar & terverifikasi di Vercel.';

-- Domain disimpan huruf kecil tanpa "www." supaya lookup host konsisten.
alter table public.tenants drop constraint if exists tenants_custom_domain_check;
alter table public.tenants add constraint tenants_custom_domain_check check (
  custom_domain is null or (
    custom_domain = lower(custom_domain)
    and custom_domain !~ '^www\.'
    and custom_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$'
    and char_length(custom_domain) <= 253
  )
);

notify pgrst, 'reload schema';
