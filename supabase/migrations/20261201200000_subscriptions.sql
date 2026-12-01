-- =====================================================================
--  LANGGANAN: paket, free trial, tagihan transfer manual, panel platform
--
--  * Paket: basic (1 cabang, 3 capster), pro (3 cabang, 15 capster,
--    + poin/membership, home service, domain sendiri), bisnis (tanpa batas).
--  * Daftar mandiri -> status 'trial' 14 hari dengan fitur Pro. Satu email
--    satu kali trial (trial_claims).
--  * Owner membuat tagihan (subscription_invoices) lalu transfer; super admin
--    platform mengonfirmasi -> status 'active', paid_until bertambah.
--  * Masa tenggang 3 hari setelah trial/paid_until habis; setelah itu toko
--    dinonaktifkan di proxy (data tetap, owner masih bisa masuk ke admin).
--  * Toko lama yang sudah 'active' tanpa paid_until = gratis selamanya (bisnis).
-- =====================================================================

alter table public.tenants add column paid_until timestamptz;
update public.tenants set plan = 'bisnis' where status = 'active' and paid_until is null;
alter table public.tenants add constraint tenants_plan_check check (plan in ('basic', 'pro', 'bisnis'));
alter table public.tenants alter column plan set default 'pro';

-- ---------------------------------------------------------------------
-- Batas & fitur per paket (trial = fitur Pro)
-- ---------------------------------------------------------------------
create or replace function public.plan_of(p_status public.tenant_status, p_plan text)
returns text language sql immutable set search_path = '' as $$
  select case when p_status = 'trial' then 'pro' else coalesce(p_plan, 'basic') end
$$;

create or replace function public.plan_limits(p_plan text)
returns table (max_branches int, max_capsters int, points boolean, home_service boolean, custom_domain boolean)
language sql immutable set search_path = '' as $$
  select v.max_branches, v.max_capsters, v.points, v.home_service, v.custom_domain from (values
    ('basic', 1, 3, false, false, false),
    ('pro', 3, 15, true, true, true),
    ('bisnis', null::int, null::int, true, true, true)
  ) as v(plan, max_branches, max_capsters, points, home_service, custom_domain)
  where v.plan = p_plan
$$;

create or replace function public.tenant_limits(p_tenant uuid)
returns table (plan text, max_branches int, max_capsters int, points boolean, home_service boolean, custom_domain boolean)
language sql stable security definer set search_path = '' as $$
  select public.plan_of(t.status, t.plan), l.*
  from public.tenants t
  cross join lateral public.plan_limits(public.plan_of(t.status, t.plan)) l
  where t.id = p_tenant
$$;

-- Cabang & capster baru dibatasi paket (yang sudah ada tidak dihapus saat turun paket).
create or replace function public.tg_branch_plan_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_l record;
  v_n int;
begin
  select * into v_l from public.tenant_limits(new.tenant_id);
  if v_l.max_branches is not null then
    select count(*) into v_n from public.branches where tenant_id = new.tenant_id;
    if v_n >= v_l.max_branches then
      raise exception 'Paket % maksimal % cabang. Upgrade paket di menu Langganan.', initcap(v_l.plan), v_l.max_branches
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger branches_plan_limit before insert on public.branches
  for each row execute function public.tg_branch_plan_limit();

create or replace function public.tg_capster_plan_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := new.tenant_id;
  v_l record;
  v_n int;
begin
  if v_tenant is null then
    select tenant_id into v_tenant from public.branches where id = new.branch_id;
  end if;
  select * into v_l from public.tenant_limits(v_tenant);
  if v_l.max_capsters is not null and new.is_active then
    select count(*) into v_n from public.capsters
    where tenant_id = v_tenant and is_active and id <> new.id;
    if v_n >= v_l.max_capsters then
      raise exception 'Paket % maksimal % capster aktif. Upgrade paket di menu Langganan.', initcap(v_l.plan), v_l.max_capsters
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger capsters_plan_limit before insert or update of is_active on public.capsters
  for each row when (new.is_active)
  execute function public.tg_capster_plan_limit();

-- Fitur berbayar: poin & membership, domain sendiri.
create or replace function public.tg_tenant_plan_features()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_l record;
begin
  select * into v_l from public.plan_limits(public.plan_of(new.status, new.plan));
  if new.loyalty_points_enabled and not v_l.points
     and (tg_op = 'INSERT' or not old.loyalty_points_enabled or new.plan is distinct from old.plan
          or new.status is distinct from old.status) then
    raise exception 'Poin & membership tersedia mulai paket Pro.' using errcode = 'P0001';
  end if;
  if new.custom_domain is not null and not v_l.custom_domain
     and (tg_op = 'INSERT' or old.custom_domain is distinct from new.custom_domain
          or new.plan is distinct from old.plan or new.status is distinct from old.status) then
    raise exception 'Domain sendiri tersedia mulai paket Pro.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger tenants_plan_features before insert or update on public.tenants
  for each row execute function public.tg_tenant_plan_features();

create or replace function public.tg_branch_home_service_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.home_service_enabled and (tg_op = 'INSERT' or not old.home_service_enabled)
     and not coalesce((select home_service from public.tenant_limits(new.tenant_id)), false) then
    raise exception 'Home service tersedia mulai paket Pro.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger branches_home_service_plan before insert or update of home_service_enabled on public.branches
  for each row execute function public.tg_branch_home_service_plan();

-- ---------------------------------------------------------------------
-- Tagihan langganan (transfer manual)
-- ---------------------------------------------------------------------
create table public.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  plan text not null check (plan in ('basic', 'pro', 'bisnis')),
  months int not null check (months in (1, 3, 6, 12)),
  amount int not null check (amount > 0),
  unique_code int not null check (unique_code between 1 and 999),
  total int not null check (total > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  claimed_at timestamptz,
  paid_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  period_start timestamptz,
  period_end timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create unique index subscription_invoices_one_pending on public.subscription_invoices (tenant_id) where status = 'pending';
create index subscription_invoices_tenant_idx on public.subscription_invoices (tenant_id, created_at desc);
create index subscription_invoices_status_idx on public.subscription_invoices (status, created_at desc);

alter table public.subscription_invoices enable row level security;
create policy subscription_invoices_read on public.subscription_invoices for select to authenticated
  using (public.is_tenant_admin(tenant_id) or public.is_platform_admin());
grant select on public.subscription_invoices to authenticated;
revoke insert, update, delete, truncate on public.subscription_invoices from anon, authenticated;
grant all on public.subscription_invoices to service_role;

-- Rekening tujuan & kontak platform (satu baris; hanya service role).
create table public.platform_settings (
  id int primary key default 1 check (id = 1),
  bank_name text not null default '',
  bank_account text not null default '',
  bank_holder text not null default '',
  whatsapp text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id) values (1) on conflict do nothing;
alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
grant all on public.platform_settings to service_role;

-- Satu email satu kali free trial.
create table public.trial_claims (
  email text primary key check (email = lower(email)),
  tenant_id uuid references public.tenants (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.trial_claims enable row level security;
revoke all on public.trial_claims from anon, authenticated;
grant all on public.trial_claims to service_role;

-- ---------------------------------------------------------------------
-- Daftar mandiri: toko baru + owner + 1 cabang + layanan & tier contoh
-- ---------------------------------------------------------------------
create or replace function public.create_tenant_signup(
  p_owner uuid,
  p_slug text,
  p_name text,
  p_branch_name text,
  p_city text,
  p_address text,
  p_phone text,
  p_timezone text default 'Asia/Jakarta',
  p_trial_days int default 14
)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text;
  v_tenant uuid;
  v_branch uuid;
  v_short text;
begin
  select lower(email) into v_email from public.profiles where id = p_owner;
  if v_email is null then
    raise exception 'Akun pemilik tidak ditemukan.';
  end if;
  if exists (select 1 from public.trial_claims where email = v_email) then
    raise exception 'TRIAL_USED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tenants where slug = p_slug) or public.is_reserved_slug(p_slug) then
    raise exception 'SLUG_TAKEN' using errcode = 'P0001';
  end if;
  if p_timezone not in ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura') then
    raise exception 'Zona waktu tidak valid.';
  end if;

  v_short := upper(left(split_part(trim(p_name), ' ', 1), 16));
  insert into public.tenants (slug, name, short_name, tagline, status, plan, trial_ends_at,
                              loyalty_stamps_enabled, loyalty_points_enabled)
  values (p_slug, trim(p_name), v_short, 'Potong rapi. Antri jelas.', 'trial', 'pro',
          now() + make_interval(days => p_trial_days), true, false)
  returning id into v_tenant;

  insert into public.trial_claims (email, tenant_id) values (v_email, v_tenant);

  perform public.ensure_member(v_tenant, p_owner, null);
  update public.tenant_members set role = 'admin', branch_id = null
  where tenant_id = v_tenant and profile_id = p_owner;
  update public.profiles set phone = coalesce(nullif(phone, ''), p_phone) where id = p_owner;

  insert into public.branches (tenant_id, slug, name, address, city, phone, timezone, open_time, close_time, sort_order)
  values (v_tenant, 'utama', coalesce(nullif(trim(p_branch_name), ''), 'Cabang Utama'), trim(p_address), trim(p_city),
          p_phone, p_timezone, '10:00', '21:00', 1)
  returning id into v_branch;

  insert into public.services (tenant_id, slug, name, description, category, duration_min, base_price, sort_order)
  values
    (v_tenant, 'potong-rambut', 'Potong Rambut', 'Potong rapi + styling.', 'haircut', 30, 50000, 1),
    (v_tenant, 'potong-cuci', 'Potong + Cuci', 'Potong, keramas, dan styling.', 'haircut', 45, 65000, 2),
    (v_tenant, 'cukur-jenggot', 'Cukur Jenggot', 'Rapikan jenggot & kumis.', 'beard', 20, 35000, 3),
    (v_tenant, 'potong-anak', 'Potong Anak', 'Untuk anak sampai 12 tahun.', 'haircut', 30, 40000, 4);

  insert into public.membership_tiers (tenant_id, code, name, min_points, price, duration_days, discount_percent,
                                       point_multiplier, perks, accent, sort_order)
  values
    (v_tenant, 'bronze', 'Bronze', 0, 0, 30, 0, 1.00, array['1 poin tiap Rp1.000', 'Kode referral pribadi'], 'zinc', 1),
    (v_tenant, 'silver', 'Silver', 500, 49000, 30, 5, 1.20, array['Diskon 5% semua layanan', 'Poin x1.2'], 'blue', 2),
    (v_tenant, 'gold', 'Gold', 1500, 99000, 30, 10, 1.50, array['Diskon 10% semua layanan', 'Poin x1.5'], 'red', 3);

  perform public.refresh_branch_queue_live(v_branch);
  return v_tenant;
end $$;

-- ---------------------------------------------------------------------
-- Konfirmasi pembayaran oleh super admin platform (dipanggil service role)
-- ---------------------------------------------------------------------
create or replace function public.confirm_subscription_invoice(p_invoice uuid, p_admin uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_i public.subscription_invoices%rowtype;
  v_t public.tenants%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_l record;
begin
  select * into v_i from public.subscription_invoices where id = p_invoice for update;
  if not found then
    raise exception 'Tagihan tidak ditemukan.';
  end if;
  if v_i.status <> 'pending' then
    raise exception 'Tagihan ini sudah %.', case v_i.status when 'paid' then 'dibayar' else 'dibatalkan' end;
  end if;
  select * into v_t from public.tenants where id = v_i.tenant_id for update;

  -- Perpanjangan berlanjut dari akhir masa aktif yang belum habis.
  v_start := greatest(now(), coalesce(v_t.paid_until, now()));
  v_end := v_start + make_interval(months => v_i.months);
  select * into v_l from public.plan_limits(v_i.plan);

  update public.tenants
     set status = 'active',
         plan = v_i.plan,
         paid_until = v_end,
         loyalty_points_enabled = loyalty_points_enabled and v_l.points,
         custom_domain = case when v_l.custom_domain then custom_domain else null end,
         custom_domain_verified_at = case when v_l.custom_domain then custom_domain_verified_at else null end
   where id = v_t.id;
  if not v_l.home_service then
    update public.branches set home_service_enabled = false where tenant_id = v_t.id and home_service_enabled;
  end if;

  update public.subscription_invoices
     set status = 'paid', paid_at = now(), confirmed_by = p_admin, period_start = v_start, period_end = v_end
   where id = v_i.id;
  return jsonb_build_object('tenant_id', v_t.id, 'plan', v_i.plan, 'paid_until', v_end,
    'removed_domain', case when v_l.custom_domain then null else v_t.custom_domain end);
end $$;

revoke execute on function
  public.create_tenant_signup(uuid, text, text, text, text, text, text, text, int),
  public.confirm_subscription_invoice(uuid, uuid),
  public.tg_branch_plan_limit(),
  public.tg_capster_plan_limit(),
  public.tg_tenant_plan_features(),
  public.tg_branch_home_service_plan()
  from public, anon, authenticated;
grant execute on function
  public.create_tenant_signup(uuid, text, text, text, text, text, text, text, int),
  public.confirm_subscription_invoice(uuid, uuid)
  to service_role;
revoke execute on function public.tenant_limits(uuid) from public, anon;
grant execute on function public.tenant_limits(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
