-- =====================================================================
--  MULTI-TOKO (multi-tenant)
--
--  Setiap client (pemilik barbershop) = 1 baris "tenants". Semua data
--  inti diberi tenant_id; referensi antar tabel memakai FOREIGN KEY
--  komposit (tenant_id, id) sehingga database sendiri menolak data yang
--  menyilang toko (mis. booking toko A memakai capster toko B).
--
--  Akun Supabase Auth bersifat global (1 email = 1 akun untuk semua
--  toko). Role, cabang, poin, dan referral per toko disimpan di
--  tenant_members. profiles hanya berisi data pribadi.
--
--  Data yang sudah ada dipindahkan ke toko pertama "pole".
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TENANTS
-- ---------------------------------------------------------------------
create type public.tenant_status as enum ('trial', 'active', 'suspended');

create or replace function public.is_reserved_slug(p text)
returns boolean language sql immutable set search_path = '' as $$
  select p = any (array[
    'www', 'app', 'api', 'admin', 'platform', 'dashboard', 'mail', 'smtp', 'ftp', 'static',
    'assets', 'cdn', 'img', 'media', 'auth', 'login', 'register', 'daftar', 'masuk', 'help',
    'support', 'blog', 'docs', 'status', 'billing', 'demo', 'test', 'dev', 'staging', 'root'
  ])
$$;

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$' and slug !~ '--' and not public.is_reserved_slug(slug)),
  name text not null check (char_length(trim(name)) between 2 and 60),
  short_name text not null default '' check (char_length(short_name) <= 16),
  tagline text not null default '',
  payment_instructions text[] not null default '{}',
  status public.tenant_status not null default 'trial',
  trial_ends_at timestamptz,
  plan text not null default 'basic',
  custom_domain text unique check (custom_domain is null or custom_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.tenants is 'Toko / client SaaS. Subdomain = slug.';

create trigger tenants_updated before update on public.tenants
  for each row execute function public.tg_set_updated_at();

-- Toko pertama untuk data yang sudah ada (id tetap, dipakai juga oleh seed.sql).
do $$
begin
  if exists (select 1 from public.branches) or exists (select 1 from public.profiles) then
    insert into public.tenants (id, slug, name, short_name, tagline, payment_instructions, status)
    values (
      '0a000000-0000-4000-8000-000000000001', 'pole', 'POLE BARBER CO.', 'POLE',
      'Potong tegas. Antri jelas.',
      array[
        'Transfer ke BCA 123 456 7890 a.n. PT Pole Barber Indonesia',
        'atau scan QRIS / bayar tunai di kasir cabang mana saja',
        'Tulis nama + nomor HP di catatan transfer, lalu isi referensi di form'
      ],
      'active'
    )
    on conflict (id) do nothing;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. KOLOM tenant_id DI SEMUA TABEL INTI + BACKFILL
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  v_pole constant uuid := '0a000000-0000-4000-8000-000000000001';
begin
  foreach t in array array[
    'branches', 'services', 'branch_service_prices', 'capsters', 'bookings', 'membership_tiers',
    'memberships', 'home_service_requests', 'point_transactions', 'lookbook_items', 'branch_queue_live'
  ] loop
    execute format('alter table public.%I add column tenant_id uuid references public.tenants (id) on delete cascade', t);
    if exists (select 1 from public.tenants where id = v_pole) then
      execute format('update public.%I set tenant_id = %L', t, v_pole);
    end if;
    execute format('alter table public.%I alter column tenant_id set not null', t);
  end loop;
end $$;

-- Kunci komposit sebagai target FK (tenant_id, id).
alter table public.branches add constraint branches_tenant_id_id_key unique (tenant_id, id);
alter table public.services add constraint services_tenant_id_id_key unique (tenant_id, id);
alter table public.capsters add constraint capsters_tenant_id_id_key unique (tenant_id, id);
alter table public.membership_tiers add constraint membership_tiers_tenant_id_id_key unique (tenant_id, id);

-- Slug / kode unik per toko (bukan global).
alter table public.branches drop constraint branches_slug_key;
alter table public.branches add constraint branches_tenant_slug_key unique (tenant_id, slug);
alter table public.services drop constraint services_slug_key;
alter table public.services add constraint services_tenant_slug_key unique (tenant_id, slug);
alter table public.capsters drop constraint capsters_slug_key;
alter table public.capsters add constraint capsters_tenant_slug_key unique (tenant_id, slug);
alter table public.membership_tiers drop constraint membership_tiers_code_key;
alter table public.membership_tiers add constraint membership_tiers_tenant_code_key unique (tenant_id, code);

drop index public.memberships_one_pending_idx;
create unique index memberships_one_pending_idx on public.memberships (tenant_id, profile_id) where status = 'pending';

-- FK komposit: referensi wajib satu toko.
alter table public.services drop constraint services_branch_id_fkey,
  add constraint services_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade;

alter table public.branch_service_prices
  drop constraint branch_service_prices_branch_id_fkey,
  drop constraint branch_service_prices_service_id_fkey,
  add constraint bsp_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  add constraint bsp_service_fkey foreign key (tenant_id, service_id)
    references public.services (tenant_id, id) on delete cascade;

alter table public.capsters drop constraint capsters_branch_id_fkey,
  add constraint capsters_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict;

alter table public.bookings
  drop constraint bookings_branch_id_fkey,
  drop constraint bookings_capster_id_fkey,
  drop constraint bookings_service_id_fkey,
  add constraint bookings_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  add constraint bookings_capster_fkey foreign key (tenant_id, capster_id)
    references public.capsters (tenant_id, id) on delete set null (capster_id),
  add constraint bookings_service_fkey foreign key (tenant_id, service_id)
    references public.services (tenant_id, id) on delete restrict;

alter table public.membership_tiers drop constraint membership_tiers_branch_id_fkey,
  add constraint membership_tiers_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade;

alter table public.memberships
  drop constraint memberships_branch_id_fkey,
  drop constraint memberships_tier_id_fkey,
  add constraint memberships_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  add constraint memberships_tier_fkey foreign key (tenant_id, tier_id)
    references public.membership_tiers (tenant_id, id) on delete restrict;

alter table public.home_service_requests
  drop constraint home_service_requests_branch_id_fkey,
  drop constraint home_service_requests_service_id_fkey,
  drop constraint home_service_requests_assigned_capster_id_fkey,
  add constraint hsr_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete restrict,
  add constraint hsr_service_fkey foreign key (tenant_id, service_id)
    references public.services (tenant_id, id) on delete restrict,
  add constraint hsr_capster_fkey foreign key (tenant_id, assigned_capster_id)
    references public.capsters (tenant_id, id) on delete set null (assigned_capster_id);

alter table public.point_transactions drop constraint point_transactions_branch_id_fkey,
  add constraint point_tx_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete set null (branch_id);

alter table public.lookbook_items
  drop constraint lookbook_items_branch_id_fkey,
  drop constraint lookbook_items_capster_id_fkey,
  add constraint lookbook_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade,
  add constraint lookbook_capster_fkey foreign key (tenant_id, capster_id)
    references public.capsters (tenant_id, id) on delete set null (capster_id);

alter table public.branch_queue_live drop constraint branch_queue_live_branch_id_fkey,
  add constraint queue_live_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete cascade;

create index branches_tenant_idx on public.branches (tenant_id, sort_order);
create index services_tenant_idx on public.services (tenant_id, sort_order);
create index capsters_tenant_idx on public.capsters (tenant_id, sort_order);
create index bookings_tenant_sched_idx on public.bookings (tenant_id, scheduled_at desc);
create index bookings_tenant_customer_idx on public.bookings (tenant_id, customer_id, scheduled_at desc);
create index tiers_tenant_idx on public.membership_tiers (tenant_id, sort_order);
create index memberships_tenant_profile_idx on public.memberships (tenant_id, profile_id, status);
create index hsr_tenant_customer_idx on public.home_service_requests (tenant_id, customer_id, created_at desc);
create index point_tx_tenant_profile_idx on public.point_transactions (tenant_id, profile_id, created_at desc);
create index lookbook_tenant_idx on public.lookbook_items (tenant_id, category) where is_published;
create index queue_live_tenant_idx on public.branch_queue_live (tenant_id);

-- Tabel yang selalu punya cabang: tenant_id diisi otomatis dari cabangnya
-- (kalau diisi manual tapi beda toko, FK komposit menolak).
create or replace function public.tg_fill_tenant_from_branch()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.tenant_id is null and new.branch_id is not null then
    select b.tenant_id into new.tenant_id from public.branches b where b.id = new.branch_id;
  end if;
  return new;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'branch_service_prices', 'capsters', 'bookings', 'memberships',
    'home_service_requests', 'lookbook_items', 'branch_queue_live'
  ] loop
    execute format(
      'create trigger %I before insert on public.%I for each row execute function public.tg_fill_tenant_from_branch()',
      t || '_fill_tenant', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. TENANT MEMBERS (role, cabang, poin, referral per toko)
-- ---------------------------------------------------------------------
create table public.tenant_members (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.user_role not null default 'customer',
  -- admin: null = owner / admin semua cabang toko, terisi = admin cabang tsb.
  -- capster: cabang tempat bekerja. customer: tidak dipakai.
  branch_id uuid,
  referral_code text not null,
  referred_by uuid references public.profiles (id) on delete set null,
  points_balance int not null default 0,
  lifetime_points int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, profile_id),
  constraint tenant_members_referral_key unique (tenant_id, referral_code),
  constraint tenant_members_branch_fkey foreign key (tenant_id, branch_id)
    references public.branches (tenant_id, id) on delete set null (branch_id),
  constraint tenant_members_no_self_referral check (referred_by is distinct from profile_id)
);
create index tenant_members_profile_idx on public.tenant_members (profile_id);
create index tenant_members_role_idx on public.tenant_members (tenant_id, role);

create trigger tenant_members_updated before update on public.tenant_members
  for each row execute function public.tg_set_updated_at();

alter table public.profiles add column is_platform_admin boolean not null default false;

-- Pindahkan role/poin/referral dari profiles ke toko pertama.
do $$
begin
  if exists (select 1 from public.tenants where id = '0a000000-0000-4000-8000-000000000001') then
    insert into public.tenant_members (
      tenant_id, profile_id, role, branch_id, referral_code, referred_by, points_balance, lifetime_points, created_at
    )
    select '0a000000-0000-4000-8000-000000000001', p.id, p.role, p.branch_id, p.referral_code, p.referred_by,
           p.points_balance, p.lifetime_points, p.created_at
    from public.profiles p
    on conflict do nothing;
    -- Super admin lama = admin platform.
    update public.profiles set is_platform_admin = true where role = 'admin' and branch_id is null;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. HAPUS POLICY & FUNGSI LAMA (ditulis ulang tenant-aware di bawah)
-- ---------------------------------------------------------------------
drop policy branches_read on public.branches;
drop policy services_read on public.services;
drop policy bsp_read on public.branch_service_prices;
drop policy capsters_read on public.capsters;
drop policy tiers_read on public.membership_tiers;
drop policy lookbook_read on public.lookbook_items;
drop policy queue_live_read on public.branch_queue_live;
drop policy profiles_read on public.profiles;
drop policy profiles_update_self on public.profiles;
drop policy bookings_read_own on public.bookings;
drop policy bookings_read_staff on public.bookings;
drop policy hsr_read_own on public.home_service_requests;
drop policy hsr_read_staff on public.home_service_requests;
drop policy memberships_read_own on public.memberships;
drop policy memberships_read_admin on public.memberships;
drop policy point_tx_read_own on public.point_transactions;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute 'drop policy if exists "media admin read" on storage.objects';
    execute 'drop policy if exists "media admin insert" on storage.objects';
    execute 'drop policy if exists "media admin update" on storage.objects';
    execute 'drop policy if exists "media admin delete" on storage.objects';
  end if;
end $$;

drop function public.current_role_is(public.user_role);
drop function public.is_admin();
drop function public.is_super_admin();
drop function public.effective_tier(uuid);
drop function public.get_branch_queue_count(uuid);
drop function public.check_referral_code(text);
drop function public.get_my_loyalty();

-- Data pribadi tetap di profiles; sisanya sudah pindah ke tenant_members.
alter table public.profiles
  drop column role,
  drop column branch_id,
  drop column referral_code,
  drop column referred_by,
  drop column points_balance,
  drop column lifetime_points;

-- ---------------------------------------------------------------------
-- 5. HELPER RLS (SECURITY DEFINER -> tidak rekursif)
-- ---------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_platform_admin from public.profiles where id = (select auth.uid())), false)
$$;

create or replace function public.tenant_role(p_tenant uuid)
returns public.user_role language sql stable security definer set search_path = '' as $$
  select role from public.tenant_members where tenant_id = p_tenant and profile_id = (select auth.uid())
$$;

create or replace function public.is_tenant_admin(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_members
    where tenant_id = p_tenant and profile_id = (select auth.uid()) and role = 'admin'
  )
$$;

create or replace function public.is_tenant_owner(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_members
    where tenant_id = p_tenant and profile_id = (select auth.uid()) and role = 'admin' and branch_id is null
  )
$$;

create or replace function public.admin_can_access_branch(p_branch uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.branches b
    join public.tenant_members m on m.tenant_id = b.tenant_id
    where b.id = p_branch and m.profile_id = (select auth.uid()) and m.role = 'admin'
      and (m.branch_id is null or m.branch_id = b.id)
  )
$$;

-- capsters.profile_id unik global -> 1 akun maksimal 1 data capster (di 1 toko).
create or replace function public.current_capster_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
  from public.capsters c
  join public.tenant_members m on m.tenant_id = c.tenant_id and m.profile_id = c.profile_id
  where c.profile_id = (select auth.uid()) and m.role = 'capster' and c.is_active
  limit 1
$$;

create or replace function public.is_staff_of_branch(p_branch uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.admin_can_access_branch(p_branch)
    or exists (
      select 1 from public.capsters c
      join public.tenant_members m on m.tenant_id = c.tenant_id and m.profile_id = c.profile_id
      where c.profile_id = (select auth.uid()) and m.role = 'capster'
        and c.branch_id = p_branch and c.is_active
    )
$$;

-- Profil boleh dilihat: diri sendiri, atau admin toko tempat profil itu jadi member.
create or replace function public.can_view_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_profile = (select auth.uid())
    or exists (
      select 1
      from public.tenant_members t
      join public.tenant_members me on me.tenant_id = t.tenant_id
      where t.profile_id = p_profile and me.profile_id = (select auth.uid()) and me.role = 'admin'
    )
$$;

-- Path storage "<tenant_id>/..." -> hanya admin toko tsb yang boleh tulis.
create or replace function public.storage_tenant_admin(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_first text := split_part(coalesce(p_name, ''), '/', 1);
begin
  if v_first !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_tenant_admin(v_first::uuid);
end $$;

-- ---------------------------------------------------------------------
-- 6. KEANGGOTAAN TOKO (customer otomatis jadi member saat daftar/booking)
-- ---------------------------------------------------------------------
create or replace function public.ensure_member(p_tenant uuid, p_profile uuid, p_referral text default null)
returns public.tenant_members
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_m public.tenant_members%rowtype;
  v_ref uuid;
  v_code text;
begin
  select * into v_m from public.tenant_members where tenant_id = p_tenant and profile_id = p_profile;
  if found then
    return v_m;
  end if;
  if not exists (select 1 from public.tenants where id = p_tenant and status <> 'suspended') then
    raise exception 'Toko tidak ditemukan atau sedang tidak aktif.';
  end if;
  if nullif(trim(coalesce(p_referral, '')), '') is not null then
    select profile_id into v_ref from public.tenant_members
    where tenant_id = p_tenant and referral_code = upper(trim(p_referral)) and profile_id <> p_profile;
  end if;
  loop
    v_code := public.random_code(7);
    exit when not exists (
      select 1 from public.tenant_members where tenant_id = p_tenant and referral_code = v_code
    );
  end loop;
  insert into public.tenant_members (tenant_id, profile_id, role, referral_code, referred_by)
  values (p_tenant, p_profile, 'customer', v_code, v_ref)
  on conflict (tenant_id, profile_id) do nothing;
  select * into v_m from public.tenant_members where tenant_id = p_tenant and profile_id = p_profile;
  return v_m;
end $$;

-- Dipanggil saat login di situs toko: akun lama otomatis jadi customer toko ini.
create or replace function public.join_tenant(p_tenant_id uuid, p_referral_code text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_m public.tenant_members%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Silakan masuk dulu.' using errcode = '28000';
  end if;
  v_m := public.ensure_member(p_tenant_id, auth.uid(), p_referral_code);
  return jsonb_build_object('role', v_m.role, 'branch_id', v_m.branch_id, 'referral_code', v_m.referral_code);
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_tenant uuid;
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    nullif(trim(v_meta ->> 'phone'), '')
  )
  on conflict (id) do nothing;

  -- Daftar dari situs toko -> langsung jadi customer toko tsb (+ referral).
  begin
    v_tenant := nullif(trim(v_meta ->> 'tenant_id'), '')::uuid;
    if v_tenant is not null then
      perform public.ensure_member(v_tenant, new.id, v_meta ->> 'referral_code');
    end if;
  exception when others then
    -- metadata rusak / toko nonaktif tidak boleh menggagalkan pendaftaran akun
    null;
  end;
  return new;
end $$;

-- Saldo poin per toko selalu sinkron dengan ledger.
create or replace function public.tg_point_tx_apply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tenant_members
     set points_balance = points_balance + new.delta,
         lifetime_points = lifetime_points + greatest(new.delta, 0)
   where tenant_id = new.tenant_id and profile_id = new.profile_id;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 7. KATALOG (layanan global hanya berlaku di cabang toko yang sama)
-- ---------------------------------------------------------------------
drop view public.branch_service_catalog;
create view public.branch_service_catalog
with (security_invoker = true) as
select
  b.tenant_id,
  b.id as branch_id,
  s.id as service_id,
  s.slug,
  s.name,
  s.description,
  s.category,
  s.duration_min,
  s.base_price,
  coalesce(p.price, s.base_price) as price,
  s.home_service_available,
  coalesce(
    p.home_service_price,
    (ceil(coalesce(p.price, s.base_price) * 1.5 / 1000.0) * 1000)::int
  ) as home_service_price,
  (s.branch_id is not null) as is_exclusive,
  s.sort_order
from public.branches b
join public.services s
  on s.tenant_id = b.tenant_id and s.is_active and (s.branch_id is null or s.branch_id = b.id)
left join public.branch_service_prices p
  on p.branch_id = b.id and p.service_id = s.id
where b.is_active and coalesce(p.is_available, true);

-- ---------------------------------------------------------------------
-- 8. TIER EFEKTIF & ANTRIAN (per toko)
-- ---------------------------------------------------------------------
create or replace function public.effective_tier(p_tenant uuid, p_profile uuid)
returns table (
  tier_id uuid, tier_code text, tier_name text, discount_percent int,
  point_multiplier numeric, via text, membership_ends_at timestamptz, sort_order int
)
language sql stable security definer set search_path = '' as $$
  with m as (
    select coalesce(
      (select lifetime_points from public.tenant_members where tenant_id = p_tenant and profile_id = p_profile),
      0
    ) as lifetime_points
  ),
  candidates as (
    select t.id, t.code, t.name, t.discount_percent, t.point_multiplier,
           'points'::text as via, null::timestamptz as m_end, t.sort_order
    from public.membership_tiers t, m
    where t.tenant_id = p_tenant and t.is_active and t.min_points <= m.lifetime_points
    union all
    select t.id, t.code, t.name, t.discount_percent, t.point_multiplier,
           'membership'::text, ms.ends_at, t.sort_order
    from public.memberships ms
    join public.membership_tiers t on t.id = ms.tier_id
    where ms.tenant_id = p_tenant and ms.profile_id = p_profile and ms.status = 'active'
      and ms.starts_at <= now() and ms.ends_at > now()
  )
  select c.id, c.code, c.name, c.discount_percent, c.point_multiplier, c.via, c.m_end, c.sort_order
  from candidates c
  order by c.sort_order desc, (c.via = 'membership') desc
  limit 1
$$;

create or replace function public.get_branch_queue_count(p_tenant_id uuid default null, p_branch_id uuid default null)
returns table (branch_id uuid, waiting int, in_service int, upcoming int, total int)
language sql stable security definer set search_path = '' as $$
  with br as (
    select b.id, ((now() at time zone b.timezone)::date)::timestamp at time zone b.timezone as day_start
    from public.branches b
    where b.is_active
      and (p_tenant_id is not null or p_branch_id is not null)
      and (p_tenant_id is null or b.tenant_id = p_tenant_id)
      and (p_branch_id is null or b.id = p_branch_id)
  )
  select
    br.id,
    (count(bk.id) filter (where bk.status = 'checked_in'))::int,
    (count(bk.id) filter (where bk.status = 'in_progress'))::int,
    (select count(*)::int from public.bookings u
      where u.branch_id = br.id and u.source = 'online' and u.status = 'confirmed'
        and u.scheduled_at >= now() - interval '15 minutes'
        and u.scheduled_at <= now() + interval '60 minutes'),
    (count(bk.id))::int
  from br
  left join public.bookings bk
    on bk.branch_id = br.id
   and bk.status in ('checked_in', 'in_progress')
   and coalesce(bk.checked_in_at, bk.started_at, bk.created_at) >= br.day_start
  group by br.id
$$;

create or replace function public.refresh_branch_queue_live(p_branch uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.branch_queue_live as l (branch_id, waiting, in_service, upcoming, updated_at)
  select q.branch_id, q.waiting, q.in_service, q.upcoming, now()
  from public.get_branch_queue_count(null, p_branch) q
  on conflict (branch_id) do update
    set waiting = excluded.waiting,
        in_service = excluded.in_service,
        upcoming = excluded.upcoming,
        updated_at = now()
    where (l.waiting, l.in_service, l.upcoming)
      is distinct from (excluded.waiting, excluded.in_service, excluded.upcoming);
end $$;

-- ---------------------------------------------------------------------
-- 9. RPC BOOKING (tenant-aware)
-- ---------------------------------------------------------------------
create or replace function public.create_booking(
  p_branch_id uuid,
  p_service_id uuid,
  p_capster_id uuid,
  p_scheduled_at timestamptz,
  p_notes text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_branch public.branches%rowtype;
  v_cat record;
  v_end timestamptz;
  v_local_date date;
  v_local_start time;
  v_offset_sec int;
  v_capster uuid;
  v_tier record;
  v_discount int := 0;
  v_code text;
  v_id uuid;
  v_token text;
  v_active int;
begin
  if v_uid is null then
    raise exception 'Silakan masuk dulu untuk booking.' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profil akun tidak ditemukan.';
  end if;

  select * into v_branch from public.branches where id = p_branch_id and is_active;
  if not found then
    raise exception 'Cabang tidak ditemukan atau sedang tidak aktif.';
  end if;
  perform public.ensure_member(v_branch.tenant_id, v_uid, null);

  select c.* into v_cat from public.branch_service_catalog c
  where c.branch_id = p_branch_id and c.service_id = p_service_id;
  if not found then
    raise exception 'Layanan tidak tersedia di cabang ini.';
  end if;

  v_end := p_scheduled_at + make_interval(mins => v_cat.duration_min);
  v_local_date := (p_scheduled_at at time zone v_branch.timezone)::date;
  v_local_start := (p_scheduled_at at time zone v_branch.timezone)::time;

  if p_scheduled_at < now() + interval '5 minutes' then
    raise exception 'Jam yang dipilih sudah lewat. Pilih jam lain.';
  end if;
  if p_scheduled_at > now() + interval '30 days' then
    raise exception 'Booking maksimal 30 hari ke depan.';
  end if;
  if v_local_start < v_branch.open_time
     or (v_end at time zone v_branch.timezone) > (v_local_date + v_branch.close_time) then
    raise exception 'Di luar jam operasional cabang (% - %).',
      to_char(v_branch.open_time, 'HH24:MI'), to_char(v_branch.close_time, 'HH24:MI');
  end if;
  v_offset_sec := extract(epoch from (v_local_start - v_branch.open_time))::int;
  if v_offset_sec % (v_branch.slot_minutes * 60) <> 0 then
    raise exception 'Jam harus mengikuti slot % menit.', v_branch.slot_minutes;
  end if;

  select count(*) into v_active from public.bookings
  where tenant_id = v_branch.tenant_id and customer_id = v_uid
    and status in ('pending', 'confirmed') and scheduled_at > now();
  if v_active >= 3 then
    raise exception 'Kamu masih punya 3 booking aktif. Selesaikan atau batalkan salah satunya dulu.';
  end if;

  if p_capster_id is not null then
    perform 1 from public.capsters c
    where c.id = p_capster_id and c.branch_id = p_branch_id and c.is_active;
    if not found then
      raise exception 'Capster tidak tersedia di cabang ini.';
    end if;
    if exists (
      select 1 from public.get_branch_day_bookings(p_branch_id, v_local_date) o
      where o.capster_id = p_capster_id and o.starts_at < v_end and o.ends_at > p_scheduled_at
    ) then
      raise exception 'Slot ini baru saja terisi. Pilih jam atau capster lain.' using errcode = 'P0409';
    end if;
    v_capster := p_capster_id;
  else
    select c.id into v_capster
    from public.capsters c
    where c.branch_id = p_branch_id and c.is_active
      and not exists (
        select 1 from public.get_branch_day_bookings(p_branch_id, v_local_date) o
        where o.capster_id = c.id and o.starts_at < v_end and o.ends_at > p_scheduled_at
      )
    order by (
      select count(*) from public.bookings x
      where x.capster_id = c.id
        and x.scheduled_at >= (v_local_date::timestamp at time zone v_branch.timezone)
        and x.scheduled_at < ((v_local_date + 1)::timestamp at time zone v_branch.timezone)
        and x.status not in ('cancelled', 'no_show')
    ), c.sort_order, random()
    limit 1;
    if v_capster is null then
      raise exception 'Semua capster penuh di jam ini. Pilih jam lain.' using errcode = 'P0409';
    end if;
  end if;

  select * into v_tier from public.effective_tier(v_branch.tenant_id, v_uid);
  if found then
    v_discount := floor(v_cat.price * coalesce(v_tier.discount_percent, 0) / 100.0)::int;
  end if;

  loop
    v_code := 'BRB-' || public.random_code(6);
    exit when not exists (select 1 from public.bookings b where b.booking_code = v_code);
  end loop;

  begin
    insert into public.bookings (
      tenant_id, branch_id, capster_id, service_id, customer_id, source, status, booking_code,
      customer_name, customer_phone, scheduled_at, duration_min, price, discount, notes, created_by
    ) values (
      v_branch.tenant_id, p_branch_id, v_capster, p_service_id, v_uid, 'online', 'confirmed', v_code,
      coalesce(nullif(v_profile.full_name, ''), split_part(coalesce(v_profile.email, ''), '@', 1), 'Customer'),
      v_profile.phone, p_scheduled_at, v_cat.duration_min, v_cat.price, v_discount,
      nullif(trim(coalesce(p_notes, '')), ''), v_uid
    )
    returning id, qr_token into v_id, v_token;
  exception when exclusion_violation then
    raise exception 'Slot ini baru saja terisi. Pilih jam atau capster lain.' using errcode = 'P0409';
  end;

  return jsonb_build_object(
    'id', v_id, 'booking_code', v_code, 'qr_token', v_token,
    'capster_id', v_capster, 'price', v_cat.price, 'discount', v_discount
  );
end $$;

create or replace function public.award_booking_points(p_booking_id uuid)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_tier record;
  v_mult numeric := 1;
  v_points int := 0;
  v_ref uuid;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_b.customer_id is null then
    return 0;
  end if;
  if v_b.points_awarded > 0 then
    return v_b.points_awarded;
  end if;
  perform public.ensure_member(v_b.tenant_id, v_b.customer_id, null);

  select * into v_tier from public.effective_tier(v_b.tenant_id, v_b.customer_id);
  if found then
    v_mult := coalesce(v_tier.point_multiplier, 1);
  end if;
  v_points := floor(greatest(v_b.price - v_b.discount, 0) / 1000.0 * v_mult)::int;

  if v_points > 0 then
    insert into public.point_transactions (tenant_id, profile_id, branch_id, booking_id, delta, reason, note)
    values (v_b.tenant_id, v_b.customer_id, v_b.branch_id, v_b.id, v_points, 'booking', 'Booking ' || v_b.booking_code)
    on conflict do nothing;
    update public.bookings set points_awarded = v_points where id = v_b.id;
  end if;

  -- Referral (per toko): bonus saat teman pertama kali selesai potong di toko ini.
  select m.referred_by into v_ref
  from public.tenant_members m
  where m.tenant_id = v_b.tenant_id and m.profile_id = v_b.customer_id;
  if v_ref is not null
    and exists (select 1 from public.tenant_members r where r.tenant_id = v_b.tenant_id and r.profile_id = v_ref)
    and not exists (
      select 1 from public.point_transactions
      where tenant_id = v_b.tenant_id and profile_id = v_b.customer_id and reason = 'referral_referee'
    ) then
    insert into public.point_transactions (tenant_id, profile_id, branch_id, booking_id, delta, reason, note)
    values
      (v_b.tenant_id, v_ref, v_b.branch_id, v_b.id, 100, 'referral_referrer', 'Bonus referral: teman pertama kali potong'),
      (v_b.tenant_id, v_b.customer_id, v_b.branch_id, v_b.id, 50, 'referral_referee', 'Bonus member baru via referral')
    on conflict do nothing;
  end if;

  return v_points;
end $$;

create or replace function public.add_walk_in(
  p_service_id uuid,
  p_customer_name text,
  p_customer_phone text default null,
  p_capster_id uuid default null,
  p_branch_id uuid default null,
  p_notes text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := public.current_capster_id();
  v_branch uuid;
  v_tenant uuid;
  v_capster uuid;
  v_cat record;
  v_customer uuid;
  v_name text := trim(coalesce(p_customer_name, ''));
  v_queue int;
  v_code text;
  v_id uuid;
begin
  if p_capster_id is not null then
    select branch_id into v_branch from public.capsters where id = p_capster_id and is_active;
    if not found then
      raise exception 'Capster tidak ditemukan.';
    end if;
  elsif v_me is not null then
    select branch_id into v_branch from public.capsters where id = v_me;
  else
    v_branch := p_branch_id;
  end if;
  if v_branch is null then
    raise exception 'Cabang belum ditentukan.';
  end if;
  if not public.is_staff_of_branch(v_branch) then
    raise exception 'Kamu bukan staf cabang ini.' using errcode = '42501';
  end if;
  select tenant_id into v_tenant from public.branches where id = v_branch;

  v_capster := coalesce(
    p_capster_id,
    case when v_me is not null and exists (
      select 1 from public.capsters where id = v_me and branch_id = v_branch
    ) then v_me end
  );

  select c.* into v_cat from public.branch_service_catalog c
  where c.branch_id = v_branch and c.service_id = p_service_id;
  if not found then
    raise exception 'Layanan tidak tersedia di cabang ini.';
  end if;

  -- Hubungkan ke akun customer TOKO INI berdasarkan nomor HP (supaya dapat poin).
  if nullif(public.normalize_phone(p_customer_phone), '') is not null then
    select p.id into v_customer
    from public.profiles p
    join public.tenant_members m on m.profile_id = p.id and m.tenant_id = v_tenant and m.role = 'customer'
    where public.normalize_phone(p.phone) = public.normalize_phone(p_customer_phone)
    order by m.created_at
    limit 1;
    if v_customer is not null and v_name = '' then
      select full_name into v_name from public.profiles where id = v_customer;
    end if;
  end if;
  if length(v_name) < 2 then
    raise exception 'Nama customer wajib diisi.';
  end if;

  loop
    v_code := 'WLK-' || public.random_code(6);
    exit when not exists (select 1 from public.bookings b where b.booking_code = v_code);
  end loop;

  v_queue := public.next_queue_number(v_branch);
  insert into public.bookings (
    tenant_id, branch_id, capster_id, service_id, customer_id, source, status, booking_code,
    customer_name, customer_phone, scheduled_at, duration_min, price, discount,
    notes, queue_number, checked_in_at, created_by
  ) values (
    v_tenant, v_branch, v_capster, p_service_id, v_customer, 'walk_in', 'checked_in', v_code,
    v_name, nullif(trim(coalesce(p_customer_phone, '')), ''), now(), v_cat.duration_min, v_cat.price, 0,
    nullif(trim(coalesce(p_notes, '')), ''), v_queue, now(), auth.uid()
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'booking_code', v_code, 'queue_number', v_queue,
    'capster_id', v_capster, 'linked_customer', v_customer is not null);
end $$;

-- ---------------------------------------------------------------------
-- 10. RPC HOME SERVICE & MEMBERSHIP (tenant-aware)
-- ---------------------------------------------------------------------
create or replace function public.request_home_service(
  p_branch_id uuid,
  p_service_id uuid,
  p_preferred_at timestamptz,
  p_address text,
  p_contact_name text,
  p_contact_phone text,
  p_people_count int default 1,
  p_address_note text default null,
  p_customer_note text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_branch public.branches%rowtype;
  v_cat record;
  v_local timestamp;
  v_open int;
  v_total int;
  v_id uuid;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Silakan masuk dulu.' using errcode = '28000';
  end if;
  select * into v_branch from public.branches where id = p_branch_id and is_active;
  if not found or not v_branch.home_service_enabled then
    raise exception 'Cabang ini belum melayani home service.';
  end if;
  perform public.ensure_member(v_branch.tenant_id, v_uid, null);
  select c.* into v_cat from public.branch_service_catalog c
  where c.branch_id = p_branch_id and c.service_id = p_service_id and c.home_service_available;
  if not found then
    raise exception 'Layanan ini tidak tersedia untuk home service.';
  end if;
  if p_people_count is null or p_people_count < 1 or p_people_count > 10 then
    raise exception 'Jumlah orang 1 - 10.';
  end if;
  if p_preferred_at < now() + interval '2 hours' then
    raise exception 'Home service minimal dipesan 2 jam sebelumnya.';
  end if;
  if p_preferred_at > now() + interval '30 days' then
    raise exception 'Maksimal 30 hari ke depan.';
  end if;
  v_local := p_preferred_at at time zone v_branch.timezone;
  if v_local::time < v_branch.open_time or v_local::time >= v_branch.close_time then
    raise exception 'Pilih jam di dalam jam operasional (% - %).',
      to_char(v_branch.open_time, 'HH24:MI'), to_char(v_branch.close_time, 'HH24:MI');
  end if;
  if length(trim(coalesce(p_address, ''))) < 10 then
    raise exception 'Alamat terlalu singkat, lengkapi detailnya.';
  end if;
  if length(trim(coalesce(p_contact_name, ''))) < 2 or public.normalize_phone(p_contact_phone) is null then
    raise exception 'Nama & nomor HP kontak wajib diisi.';
  end if;

  select count(*) into v_open from public.home_service_requests
  where tenant_id = v_branch.tenant_id and customer_id = v_uid
    and status in ('requested', 'confirmed', 'assigned', 'on_the_way');
  if v_open >= 2 then
    raise exception 'Kamu masih punya 2 request home service yang berjalan.';
  end if;

  v_total := v_cat.home_service_price * p_people_count + v_branch.home_service_fee;

  loop
    v_code := 'HS-' || public.random_code(6);
    exit when not exists (select 1 from public.home_service_requests h where h.request_code = v_code);
  end loop;

  insert into public.home_service_requests (
    tenant_id, branch_id, customer_id, service_id, request_code, contact_name, contact_phone, address,
    address_note, preferred_at, people_count, unit_price, travel_fee, total_price, customer_note
  ) values (
    v_branch.tenant_id, p_branch_id, v_uid, p_service_id, v_code, trim(p_contact_name), trim(p_contact_phone),
    trim(p_address), nullif(trim(coalesce(p_address_note, '')), ''), p_preferred_at, p_people_count,
    v_cat.home_service_price, v_branch.home_service_fee, v_total,
    nullif(trim(coalesce(p_customer_note, '')), '')
  ) returning id into v_id;

  return jsonb_build_object('id', v_id, 'request_code', v_code, 'total_price', v_total);
end $$;

create or replace function public.update_home_service(
  p_id uuid,
  p_action text,
  p_capster_id uuid default null,
  p_scheduled_at timestamptz default null,
  p_total_price int default null,
  p_admin_note text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_r public.home_service_requests%rowtype;
  v_admin boolean;
  v_me uuid := public.current_capster_id();
  v_tier record;
  v_mult numeric := 1;
  v_points int := 0;
  v_next public.home_service_status;
begin
  select * into v_r from public.home_service_requests where id = p_id for update;
  if not found then
    raise exception 'Request tidak ditemukan.';
  end if;
  v_admin := public.admin_can_access_branch(v_r.branch_id);
  if not v_admin then
    if not (v_me is not null and v_r.assigned_capster_id = v_me and p_action in ('on_the_way', 'complete')) then
      raise exception 'Tidak diizinkan.' using errcode = '42501';
    end if;
  end if;
  if v_r.status in ('completed', 'cancelled') then
    raise exception 'Request sudah final (%).', v_r.status;
  end if;

  if p_action = 'confirm' then
    if v_r.status <> 'requested' then
      raise exception 'Hanya request baru yang bisa dikonfirmasi.';
    end if;
    v_next := case when v_r.assigned_capster_id is not null then 'assigned' else 'confirmed' end;
    update public.home_service_requests
       set status = v_next,
           confirmed_at = now(),
           scheduled_at = coalesce(p_scheduled_at, scheduled_at, preferred_at),
           total_price = coalesce(p_total_price, total_price),
           admin_note = coalesce(nullif(trim(coalesce(p_admin_note, '')), ''), admin_note)
     where id = v_r.id;
  elsif p_action = 'assign' then
    if p_capster_id is null or not exists (
      select 1 from public.capsters c
      where c.id = p_capster_id and c.branch_id = v_r.branch_id and c.is_active
    ) then
      raise exception 'Pilih capster aktif dari cabang ini.';
    end if;
    update public.home_service_requests
       set assigned_capster_id = p_capster_id,
           status = 'assigned',
           confirmed_at = coalesce(confirmed_at, now()),
           scheduled_at = coalesce(p_scheduled_at, scheduled_at, preferred_at),
           total_price = coalesce(p_total_price, total_price),
           admin_note = coalesce(nullif(trim(coalesce(p_admin_note, '')), ''), admin_note)
     where id = v_r.id;
  elsif p_action = 'on_the_way' then
    if v_r.status <> 'assigned' then
      raise exception 'Assign capster dulu sebelum berangkat.';
    end if;
    update public.home_service_requests set status = 'on_the_way' where id = v_r.id;
  elsif p_action = 'complete' then
    if v_r.status not in ('confirmed', 'assigned', 'on_the_way') then
      raise exception 'Request belum dikonfirmasi.';
    end if;
    select * into v_tier from public.effective_tier(v_r.tenant_id, v_r.customer_id);
    if found then
      v_mult := coalesce(v_tier.point_multiplier, 1);
    end if;
    v_points := floor(greatest(v_r.total_price - v_r.travel_fee, 0) / 1000.0 * v_mult)::int;
    update public.home_service_requests
       set status = 'completed', completed_at = now(), points_awarded = v_points
     where id = v_r.id;
    if v_points > 0 then
      perform public.ensure_member(v_r.tenant_id, v_r.customer_id, null);
      insert into public.point_transactions (tenant_id, profile_id, branch_id, home_service_id, delta, reason, note)
      values (v_r.tenant_id, v_r.customer_id, v_r.branch_id, v_r.id, v_points, 'home_service',
              'Home service ' || v_r.request_code)
      on conflict do nothing;
    end if;
  elsif p_action = 'cancel' then
    update public.home_service_requests
       set status = 'cancelled', cancelled_at = now(),
           admin_note = coalesce(nullif(trim(coalesce(p_admin_note, '')), ''), admin_note)
     where id = v_r.id;
  else
    raise exception 'Aksi tidak dikenal: %', p_action;
  end if;

  select * into v_r from public.home_service_requests where id = p_id;
  return jsonb_build_object('id', v_r.id, 'status', v_r.status, 'points_awarded', v_r.points_awarded,
    'total_price', v_r.total_price);
end $$;

create or replace function public.request_membership(
  p_tier_id uuid,
  p_branch_id uuid,
  p_payment_method text default 'transfer',
  p_payment_reference text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_tier public.membership_tiers%rowtype;
  v_branch_tenant uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Silakan masuk dulu.' using errcode = '28000';
  end if;
  select * into v_tier from public.membership_tiers where id = p_tier_id and is_active;
  if not found or v_tier.price <= 0 then
    raise exception 'Tier ini tidak bisa dibeli.';
  end if;
  select tenant_id into v_branch_tenant from public.branches where id = p_branch_id and is_active;
  if not found or v_branch_tenant <> v_tier.tenant_id then
    raise exception 'Cabang tidak valid.';
  end if;
  if v_tier.branch_id is not null and v_tier.branch_id <> p_branch_id then
    raise exception 'Tier ini khusus cabang lain.';
  end if;
  if coalesce(p_payment_method, '') not in ('transfer', 'qris', 'cash') then
    raise exception 'Metode bayar tidak valid.';
  end if;
  perform public.ensure_member(v_tier.tenant_id, v_uid, null);
  if exists (
    select 1 from public.memberships
    where tenant_id = v_tier.tenant_id and profile_id = v_uid and status = 'pending'
  ) then
    raise exception 'Masih ada permintaan membership yang menunggu konfirmasi.';
  end if;

  insert into public.memberships (tenant_id, branch_id, profile_id, tier_id, amount, payment_method, payment_reference)
  values (v_tier.tenant_id, p_branch_id, v_uid, v_tier.id, v_tier.price, p_payment_method,
          nullif(trim(coalesce(p_payment_reference, '')), ''))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'amount', v_tier.price, 'status', 'pending');
end $$;

create or replace function public.confirm_membership(
  p_membership_id uuid,
  p_approve boolean,
  p_admin_note text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_m public.memberships%rowtype;
  v_days int;
  v_start timestamptz;
begin
  select * into v_m from public.memberships where id = p_membership_id for update;
  if not found then
    raise exception 'Membership tidak ditemukan.';
  end if;
  if not public.admin_can_access_branch(v_m.branch_id) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  if v_m.status <> 'pending' then
    raise exception 'Permintaan ini sudah diproses (%).', v_m.status;
  end if;

  if p_approve then
    select duration_days into v_days from public.membership_tiers where id = v_m.tier_id;
    select greatest(now(), coalesce(max(ends_at), now())) into v_start
    from public.memberships
    where tenant_id = v_m.tenant_id and profile_id = v_m.profile_id and status = 'active' and ends_at > now();
    update public.memberships
       set status = 'active', starts_at = v_start, ends_at = v_start + make_interval(days => v_days),
           confirmed_by = auth.uid(), confirmed_at = now(),
           admin_note = nullif(trim(coalesce(p_admin_note, '')), '')
     where id = v_m.id;
  else
    update public.memberships
       set status = 'rejected', confirmed_by = auth.uid(), confirmed_at = now(),
           admin_note = nullif(trim(coalesce(p_admin_note, '')), '')
     where id = v_m.id;
  end if;

  select * into v_m from public.memberships where id = p_membership_id;
  return jsonb_build_object('id', v_m.id, 'status', v_m.status, 'starts_at', v_m.starts_at, 'ends_at', v_m.ends_at);
end $$;

create or replace function public.check_referral_code(p_tenant_id uuid, p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_members
    where tenant_id = p_tenant_id and referral_code = upper(trim(coalesce(p_code, '')))
  )
$$;

create or replace function public.get_my_loyalty(p_tenant_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'points_balance', m.points_balance,
    'lifetime_points', m.lifetime_points,
    'referral_code', m.referral_code,
    'referral_count', (
      select count(*) from public.tenant_members r
      where r.tenant_id = m.tenant_id and r.referred_by = m.profile_id
    ),
    'tier', (select to_jsonb(t) from public.effective_tier(m.tenant_id, m.profile_id) t),
    'next_tier', (
      select jsonb_build_object('code', nt.code, 'name', nt.name, 'min_points', nt.min_points)
      from public.membership_tiers nt
      where nt.tenant_id = m.tenant_id and nt.is_active and nt.min_points > m.lifetime_points
      order by nt.min_points
      limit 1
    )
  )
  from public.tenant_members m
  where m.tenant_id = p_tenant_id and m.profile_id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY (per toko)
-- ---------------------------------------------------------------------
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;

create policy tenants_read on public.tenants for select to anon, authenticated
  using (true);
create policy tenant_members_read on public.tenant_members for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_tenant_admin(tenant_id));

create policy branches_read on public.branches for select to anon, authenticated
  using (is_active or public.is_tenant_admin(tenant_id));
create policy services_read on public.services for select to anon, authenticated
  using (is_active or public.is_tenant_admin(tenant_id));
create policy bsp_read on public.branch_service_prices for select to anon, authenticated
  using (true);
create policy capsters_read on public.capsters for select to anon, authenticated
  using (is_active or public.is_tenant_admin(tenant_id));
create policy tiers_read on public.membership_tiers for select to anon, authenticated
  using (is_active or public.is_tenant_admin(tenant_id));
create policy lookbook_read on public.lookbook_items for select to anon, authenticated
  using (is_published or public.is_tenant_admin(tenant_id));
create policy queue_live_read on public.branch_queue_live for select to anon, authenticated
  using (true);

create policy profiles_read on public.profiles for select to authenticated
  using (public.can_view_profile(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy bookings_read_own on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()));
create policy bookings_read_staff on public.bookings for select to authenticated
  using (public.is_staff_of_branch(branch_id));

create policy hsr_read_own on public.home_service_requests for select to authenticated
  using (customer_id = (select auth.uid()));
create policy hsr_read_staff on public.home_service_requests for select to authenticated
  using (public.admin_can_access_branch(branch_id)
         or assigned_capster_id = (select public.current_capster_id()));

create policy memberships_read_own on public.memberships for select to authenticated
  using (profile_id = (select auth.uid()));
create policy memberships_read_admin on public.memberships for select to authenticated
  using (public.admin_can_access_branch(branch_id));

create policy point_tx_read_own on public.point_transactions for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_tenant_admin(tenant_id));

-- ---------------------------------------------------------------------
-- 12. GRANT
-- ---------------------------------------------------------------------
grant select on public.tenants, public.branch_service_catalog to anon, authenticated;
grant select on public.tenant_members to authenticated;
revoke select on public.tenant_members from anon;
revoke insert, update, delete, truncate on public.tenants, public.tenant_members from anon, authenticated;
grant all on public.tenants, public.tenant_members, public.branch_service_catalog to service_role;

revoke execute on function
  public.tg_fill_tenant_from_branch(),
  public.ensure_member(uuid, uuid, text),
  public.effective_tier(uuid, uuid),
  public.refresh_branch_queue_live(uuid),
  public.award_booking_points(uuid)
  from public, anon, authenticated;

grant execute on function
  public.is_platform_admin(),
  public.tenant_role(uuid),
  public.is_tenant_admin(uuid),
  public.is_tenant_owner(uuid),
  public.admin_can_access_branch(uuid),
  public.current_capster_id(),
  public.is_staff_of_branch(uuid),
  public.can_view_profile(uuid),
  public.storage_tenant_admin(text)
  to anon, authenticated;

revoke execute on function
  public.get_branch_queue_count(uuid, uuid),
  public.check_referral_code(uuid, text)
  from public;
grant execute on function
  public.get_branch_queue_count(uuid, uuid),
  public.check_referral_code(uuid, text)
  to anon, authenticated;

revoke execute on function
  public.join_tenant(uuid, text),
  public.get_my_loyalty(uuid)
  from public, anon;
grant execute on function
  public.join_tenant(uuid, text),
  public.get_my_loyalty(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- 13. STORAGE: file di "<tenant_id>/..." hanya bisa ditulis admin toko tsb
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute $p$create policy "media tenant admin read" on storage.objects for select to authenticated
      using (bucket_id = 'media' and public.storage_tenant_admin(name))$p$;
    execute $p$create policy "media tenant admin insert" on storage.objects for insert to authenticated
      with check (bucket_id = 'media' and public.storage_tenant_admin(name))$p$;
    execute $p$create policy "media tenant admin update" on storage.objects for update to authenticated
      using (bucket_id = 'media' and public.storage_tenant_admin(name))$p$;
    execute $p$create policy "media tenant admin delete" on storage.objects for delete to authenticated
      using (bucket_id = 'media' and public.storage_tenant_admin(name))$p$;
  end if;
end $$;

-- Realtime: tabel yang sudah dipublikasikan otomatis membawa kolom tenant_id,
-- sehingga client bisa subscribe dengan filter tenant_id=eq.<id>.
-- tenant_members sengaja TIDAK dipublikasikan (berisi poin pribadi).

notify pgrst, 'reload schema';
