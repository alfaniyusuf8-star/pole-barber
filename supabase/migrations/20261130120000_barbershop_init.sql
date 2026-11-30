-- =====================================================================
--  BARBERSHOP SAAS — skema awal multi-cabang
--  Target: Supabase (Postgres 15+). Jalankan sekali di database baru.
--
--  Prinsip:
--   * Semua tabel inti punya kolom branch_id (multi-cabang sejak awal).
--   * Baca data publik lewat RLS; semua MUTASI bisnis lewat RPC
--     SECURITY DEFINER (validasi + harga dihitung di server), atau lewat
--     service role di halaman admin (createAdminClient()).
--   * Helper RLS (current_role_is, is_admin, dst.) SECURITY DEFINER supaya
--     select internal ke profiles TIDAK memicu RLS lagi (fix "stack depth
--     limit exceeded" / infinite recursion).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- 1. ENUM
-- ---------------------------------------------------------------------
create type public.user_role as enum ('customer', 'capster', 'admin');
create type public.capster_status as enum ('available', 'busy', 'break', 'off');
create type public.booking_status as enum (
  'pending', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show'
);
create type public.booking_source as enum ('online', 'walk_in');
create type public.home_service_status as enum (
  'requested', 'confirmed', 'assigned', 'on_the_way', 'completed', 'cancelled'
);
create type public.membership_status as enum ('pending', 'active', 'rejected', 'cancelled');

-- ---------------------------------------------------------------------
-- 2. UTILITAS
-- ---------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Kode acak tanpa karakter ambigu (0/O, 1/I). 32 simbol -> tanpa bias modulo.
create or replace function public.random_code(p_len int)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  bytes bytea := extensions.gen_random_bytes(p_len);
  result text := '';
begin
  for i in 0 .. p_len - 1 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

-- 0812-3456-789 / +62 812... / 812... -> 628123456789
create or replace function public.normalize_phone(p text)
returns text language sql immutable set search_path = '' as $$
  select case
    when d = '' then null
    when d like '0%' then '62' || substr(d, 2)
    when d like '8%' then '62' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) s
$$;

-- ---------------------------------------------------------------------
-- 3. TABEL INTI
-- ---------------------------------------------------------------------
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  address text not null default '',
  city text not null default '',
  phone text,
  maps_url text,
  timezone text not null default 'Asia/Jakarta',
  open_time time not null default '10:00',
  close_time time not null default '21:00',
  slot_minutes int not null default 30 check (slot_minutes in (15, 20, 30, 60)),
  home_service_enabled boolean not null default false,
  home_service_fee int not null default 0 check (home_service_fee >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint branches_hours_valid check (close_time > open_time)
);
comment on table public.branches is 'Cabang barbershop. Kolom id = branch_id untuk tabel lain.';

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  phone text,
  avatar_url text,
  role public.user_role not null default 'customer',
  -- admin: null = super admin (semua cabang), terisi = admin cabang tsb.
  -- capster: cabang tempat dia bekerja. customer: tidak dipakai.
  branch_id uuid references public.branches (id) on delete set null,
  referral_code text not null unique,
  referred_by uuid references public.profiles (id) on delete set null,
  points_balance int not null default 0,
  lifetime_points int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_no_self_referral check (referred_by is distinct from id)
);
create index profiles_role_idx on public.profiles (role);
create index profiles_referred_by_idx on public.profiles (referred_by);
create index profiles_phone_norm_idx on public.profiles (public.normalize_phone(phone));

-- Layanan. branch_id NULL = layanan global (tersedia di semua cabang),
-- terisi = layanan eksklusif cabang tsb. Harga per cabang di branch_service_prices.
create table public.services (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text not null default '',
  category text not null default 'haircut',
  duration_min int not null default 30 check (duration_min between 10 and 240),
  base_price int not null check (base_price >= 0),
  home_service_available boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index services_branch_idx on public.services (branch_id);

create table public.branch_service_prices (
  branch_id uuid not null references public.branches (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  price int not null check (price >= 0),
  home_service_price int check (home_service_price >= 0),
  is_available boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (branch_id, service_id)
);

create table public.capsters (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id) on delete restrict,
  profile_id uuid unique references public.profiles (id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  bio text not null default '',
  specialties text[] not null default '{}',
  photo_url text,
  instagram text,
  years_experience int not null default 0 check (years_experience >= 0),
  status public.capster_status not null default 'off',
  status_updated_at timestamptz not null default now(),
  accepts_home_service boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index capsters_branch_idx on public.capsters (branch_id);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id) on delete restrict,
  capster_id uuid references public.capsters (id) on delete set null,
  service_id uuid not null references public.services (id) on delete restrict,
  customer_id uuid references public.profiles (id) on delete set null,
  source public.booking_source not null default 'online',
  status public.booking_status not null default 'confirmed',
  booking_code text not null unique default ('BRB-' || public.random_code(6)),
  qr_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  customer_name text not null default '',
  customer_phone text,
  scheduled_at timestamptz not null,
  ends_at timestamptz not null,
  duration_min int not null check (duration_min > 0),
  price int not null check (price >= 0),
  discount int not null default 0 check (discount >= 0),
  notes text,
  queue_number int,
  checked_in_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  points_awarded int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Anti double-booking untuk booking online (race-safe di level DB).
  constraint bookings_no_overlap exclude using gist (
    capster_id with =,
    tstzrange(scheduled_at, ends_at, '[)') with &&
  ) where (source = 'online' and status in ('pending', 'confirmed', 'checked_in', 'in_progress'))
);
create index bookings_branch_sched_idx on public.bookings (branch_id, scheduled_at);
create index bookings_capster_sched_idx on public.bookings (capster_id, scheduled_at);
create index bookings_customer_idx on public.bookings (customer_id, scheduled_at desc);
create index bookings_active_idx on public.bookings (branch_id, status)
  where status in ('checked_in', 'in_progress');

-- ---------------------------------------------------------------------
-- 4. MEMBERSHIP, POIN, REFERRAL
-- ---------------------------------------------------------------------
create table public.membership_tiers (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches (id) on delete cascade, -- null = semua cabang
  code text not null unique,
  name text not null,
  min_points int not null default 0 check (min_points >= 0), -- naik tier otomatis via lifetime points
  price int not null default 0 check (price >= 0),           -- 0 = tidak bisa dibeli
  duration_days int not null default 30 check (duration_days > 0),
  discount_percent int not null default 0 check (discount_percent between 0 and 100),
  point_multiplier numeric(4, 2) not null default 1.00 check (point_multiplier > 0),
  perks text[] not null default '{}',
  accent text not null default 'zinc',
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id) on delete restrict,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tier_id uuid not null references public.membership_tiers (id) on delete restrict,
  status public.membership_status not null default 'pending',
  amount int not null check (amount >= 0),
  payment_method text not null default 'transfer' check (payment_method in ('transfer', 'qris', 'cash')),
  payment_reference text,
  starts_at timestamptz,
  ends_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  admin_note text,
  created_at timestamptz not null default now()
);
create index memberships_profile_idx on public.memberships (profile_id, status);
create index memberships_branch_status_idx on public.memberships (branch_id, status);
create unique index memberships_one_pending_idx on public.memberships (profile_id) where status = 'pending';

create table public.home_service_requests (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id) on delete restrict,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete restrict,
  assigned_capster_id uuid references public.capsters (id) on delete set null,
  request_code text not null unique default ('HS-' || public.random_code(6)),
  status public.home_service_status not null default 'requested',
  contact_name text not null,
  contact_phone text not null,
  address text not null,
  address_note text,
  preferred_at timestamptz not null,
  scheduled_at timestamptz,
  people_count int not null default 1 check (people_count between 1 and 10),
  unit_price int not null check (unit_price >= 0),
  travel_fee int not null default 0 check (travel_fee >= 0),
  total_price int not null check (total_price >= 0),
  customer_note text,
  admin_note text,
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  points_awarded int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hsr_branch_status_idx on public.home_service_requests (branch_id, status);
create index hsr_customer_idx on public.home_service_requests (customer_id, created_at desc);
create index hsr_capster_idx on public.home_service_requests (assigned_capster_id);

create table public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  home_service_id uuid references public.home_service_requests (id) on delete set null,
  delta int not null check (delta <> 0),
  reason text not null check (reason in (
    'booking', 'home_service', 'referral_referrer', 'referral_referee', 'redeem', 'adjustment'
  )),
  note text,
  created_at timestamptz not null default now(),
  constraint point_tx_booking_once unique (booking_id, profile_id, reason),
  constraint point_tx_home_once unique (home_service_id, profile_id, reason)
);
create index point_tx_profile_idx on public.point_transactions (profile_id, created_at desc);

-- ---------------------------------------------------------------------
-- 5. LOOKBOOK & ANTRIAN LIVE
-- ---------------------------------------------------------------------
create table public.lookbook_items (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id) on delete cascade,
  capster_id uuid references public.capsters (id) on delete set null,
  title text not null,
  category text not null check (category ~ '^[a-z0-9-]+$'),
  image_url text,
  description text not null default '',
  is_featured boolean not null default false,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index lookbook_category_idx on public.lookbook_items (category) where is_published;

-- Ringkasan antrian per cabang, dijaga trigger dari bookings.
-- Tabel ini publik & masuk publication realtime -> badge antrian live
-- di landing page tanpa membuka data booking ke anon.
create table public.branch_queue_live (
  branch_id uuid primary key references public.branches (id) on delete cascade,
  waiting int not null default 0,
  in_service int not null default 0,
  upcoming int not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. TRIGGER updated_at & ends_at
-- ---------------------------------------------------------------------
create trigger branches_updated before update on public.branches
  for each row execute function public.tg_set_updated_at();
create trigger profiles_updated before update on public.profiles
  for each row execute function public.tg_set_updated_at();
create trigger services_updated before update on public.services
  for each row execute function public.tg_set_updated_at();
create trigger bsp_updated before update on public.branch_service_prices
  for each row execute function public.tg_set_updated_at();
create trigger capsters_updated before update on public.capsters
  for each row execute function public.tg_set_updated_at();
create trigger bookings_updated before update on public.bookings
  for each row execute function public.tg_set_updated_at();
create trigger hsr_updated before update on public.home_service_requests
  for each row execute function public.tg_set_updated_at();

create or replace function public.tg_bookings_ends_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.ends_at := new.scheduled_at + make_interval(mins => new.duration_min);
  return new;
end $$;
create trigger bookings_ends_at before insert or update of scheduled_at, duration_min on public.bookings
  for each row execute function public.tg_bookings_ends_at();

-- ---------------------------------------------------------------------
-- 7. HELPER RLS (SECURITY DEFINER -> tidak rekursif)
-- ---------------------------------------------------------------------
create or replace function public.current_role_is(p_role public.user_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = p_role
  )
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.current_role_is('admin')
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and branch_id is null
  )
$$;

create or replace function public.admin_can_access_branch(p_branch uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
      and (branch_id is null or branch_id = p_branch)
  )
$$;

create or replace function public.current_capster_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
  from public.capsters c
  join public.profiles p on p.id = c.profile_id
  where c.profile_id = (select auth.uid()) and p.role = 'capster' and c.is_active
  limit 1
$$;

create or replace function public.is_staff_of_branch(p_branch uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.admin_can_access_branch(p_branch)
    or exists (
      select 1 from public.capsters c
      join public.profiles p on p.id = c.profile_id
      where c.profile_id = (select auth.uid()) and p.role = 'capster'
        and c.branch_id = p_branch and c.is_active
    )
$$;

-- ---------------------------------------------------------------------
-- 8. PROFIL OTOMATIS SAAT SIGN UP (+ referral)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_ref uuid;
  v_code text;
begin
  if nullif(trim(v_meta ->> 'referral_code'), '') is not null then
    select id into v_ref from public.profiles
    where referral_code = upper(trim(v_meta ->> 'referral_code'));
  end if;

  loop
    v_code := public.random_code(7);
    exit when not exists (select 1 from public.profiles where referral_code = v_code);
  end loop;

  insert into public.profiles (id, email, full_name, phone, referral_code, referred_by)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    nullif(trim(v_meta ->> 'phone'), ''),
    v_code,
    v_ref
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Saldo poin selalu sinkron dengan ledger point_transactions.
create or replace function public.tg_point_tx_apply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set points_balance = points_balance + new.delta,
         lifetime_points = lifetime_points + greatest(new.delta, 0)
   where id = new.profile_id;
  return new;
end $$;
create trigger point_tx_apply after insert on public.point_transactions
  for each row execute function public.tg_point_tx_apply();

-- Setiap cabang baru langsung punya baris antrian live.
create or replace function public.tg_branch_queue_row()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.branch_queue_live (branch_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger branch_queue_row after insert on public.branches
  for each row execute function public.tg_branch_queue_row();

-- ---------------------------------------------------------------------
-- 9. KATALOG HARGA PER CABANG (view, ikut RLS pemanggil)
-- ---------------------------------------------------------------------
create or replace view public.branch_service_catalog
with (security_invoker = true) as
select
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
  on s.is_active and (s.branch_id is null or s.branch_id = b.id)
left join public.branch_service_prices p
  on p.branch_id = b.id and p.service_id = s.id
where b.is_active and coalesce(p.is_available, true);

-- ---------------------------------------------------------------------
-- 10. TIER EFEKTIF (poin seumur hidup ATAU membership berbayar aktif)
-- ---------------------------------------------------------------------
create or replace function public.effective_tier(p_profile uuid)
returns table (
  tier_id uuid, tier_code text, tier_name text, discount_percent int,
  point_multiplier numeric, via text, membership_ends_at timestamptz, sort_order int
)
language sql stable security definer set search_path = '' as $$
  with p as (
    select lifetime_points from public.profiles where id = p_profile
  ),
  candidates as (
    select t.id, t.code, t.name, t.discount_percent, t.point_multiplier,
           'points'::text as via, null::timestamptz as m_end, t.sort_order
    from public.membership_tiers t, p
    where t.is_active and t.min_points <= p.lifetime_points
    union all
    select t.id, t.code, t.name, t.discount_percent, t.point_multiplier,
           'membership'::text, m.ends_at, t.sort_order
    from public.memberships m
    join public.membership_tiers t on t.id = m.tier_id
    where m.profile_id = p_profile and m.status = 'active'
      and m.starts_at <= now() and m.ends_at > now()
  )
  select c.id, c.code, c.name, c.discount_percent, c.point_multiplier, c.via, c.m_end, c.sort_order
  from candidates c
  order by c.sort_order desc, (c.via = 'membership') desc
  limit 1
$$;

-- ---------------------------------------------------------------------
-- 11. ANTRIAN: nomor harian & ringkasan live
-- ---------------------------------------------------------------------
create or replace function public.next_queue_number(p_branch uuid)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  v_tz text;
  v_start timestamptz;
  v_next int;
begin
  select timezone into v_tz from public.branches where id = p_branch;
  v_start := ((now() at time zone v_tz)::date)::timestamp at time zone v_tz;
  perform pg_advisory_xact_lock(hashtextextended('queue:' || p_branch::text, 0));
  select coalesce(max(queue_number), 0) + 1 into v_next
  from public.bookings
  where branch_id = p_branch and queue_number is not null
    and coalesce(checked_in_at, started_at, created_at) >= v_start;
  return v_next;
end $$;

-- Jumlah antrian live per cabang (online + walk-in yang sudah datang).
-- waiting    = sudah check-in / walk-in, menunggu dipotong
-- in_service = sedang dipotong (timer jalan)
-- upcoming   = booking online terkonfirmasi yang jadwalnya <= 60 menit lagi
create or replace function public.get_branch_queue_count(p_branch_id uuid default null)
returns table (branch_id uuid, waiting int, in_service int, upcoming int, total int)
language sql stable security definer set search_path = '' as $$
  with br as (
    select b.id, ((now() at time zone b.timezone)::date)::timestamp at time zone b.timezone as day_start
    from public.branches b
    where b.is_active and (p_branch_id is null or b.id = p_branch_id)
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
  from public.get_branch_queue_count(p_branch) q
  on conflict (branch_id) do update
    set waiting = excluded.waiting,
        in_service = excluded.in_service,
        upcoming = excluded.upcoming,
        updated_at = now()
    where (l.waiting, l.in_service, l.upcoming)
      is distinct from (excluded.waiting, excluded.in_service, excluded.upcoming);
end $$;

create or replace function public.tg_bookings_queue_live()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_branch_queue_live(new.branch_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.branch_id <> new.branch_id) then
    perform public.refresh_branch_queue_live(old.branch_id);
  end if;
  return null;
end $$;
create trigger bookings_queue_live
  after insert or delete or update of status, branch_id, scheduled_at on public.bookings
  for each row execute function public.tg_bookings_queue_live();

-- ---------------------------------------------------------------------
-- 12. SLOT: data minimal booking per hari (tanpa data pribadi)
-- ---------------------------------------------------------------------
create or replace function public.get_branch_day_bookings(p_branch_id uuid, p_date date)
returns table (capster_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_date::timestamp at time zone b.timezone) as day_start,
           ((p_date + 1)::timestamp at time zone b.timezone) as day_end
    from public.branches b
    where b.id = p_branch_id and b.is_active
  )
  select
    bk.capster_id,
    case when bk.source = 'walk_in' then bk.started_at else bk.scheduled_at end,
    case
      when bk.source = 'walk_in' then
        greatest(bk.started_at + make_interval(mins => bk.duration_min), now())
      when bk.status = 'in_progress' then
        greatest(bk.ends_at, bk.started_at + make_interval(mins => bk.duration_min), now())
      else bk.ends_at
    end
  from public.bookings bk, r
  where bk.branch_id = p_branch_id
    and bk.capster_id is not null
    and (
      (bk.source = 'online'
        and bk.status in ('pending', 'confirmed', 'checked_in', 'in_progress')
        and bk.scheduled_at < r.day_end and bk.ends_at > r.day_start)
      or
      (bk.source = 'walk_in' and bk.status = 'in_progress'
        and bk.started_at < r.day_end
        and bk.started_at + make_interval(mins => bk.duration_min) > r.day_start - interval '1 day')
    )
$$;

-- ---------------------------------------------------------------------
-- 13. RPC: BOOKING ONLINE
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
  where customer_id = v_uid and status in ('pending', 'confirmed') and scheduled_at > now();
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
    -- "Siapa saja": pilih capster yang kosong & paling sedikit job hari itu.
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

  select * into v_tier from public.effective_tier(v_uid);
  if found then
    v_discount := floor(v_cat.price * coalesce(v_tier.discount_percent, 0) / 100.0)::int;
  end if;

  loop
    v_code := 'BRB-' || public.random_code(6);
    exit when not exists (select 1 from public.bookings b where b.booking_code = v_code);
  end loop;

  begin
    insert into public.bookings (
      branch_id, capster_id, service_id, customer_id, source, status, booking_code,
      customer_name, customer_phone, scheduled_at, duration_min, price, discount, notes, created_by
    ) values (
      p_branch_id, v_capster, p_service_id, v_uid, 'online', 'confirmed', v_code,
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

create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_staff boolean;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  v_staff := public.is_staff_of_branch(v_b.branch_id);

  if not v_staff then
    if v_b.customer_id is distinct from auth.uid() then
      raise exception 'Tidak diizinkan.' using errcode = '42501';
    end if;
    if v_b.status not in ('pending', 'confirmed') then
      raise exception 'Booking berstatus % tidak bisa dibatalkan.', v_b.status;
    end if;
    if v_b.scheduled_at <= now() then
      raise exception 'Jadwal sudah lewat, hubungi cabang untuk pembatalan.';
    end if;
  elsif v_b.status in ('completed', 'cancelled', 'no_show') then
    raise exception 'Booking sudah final (%).', v_b.status;
  end if;

  update public.bookings
     set status = 'cancelled', cancelled_at = now(),
         cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = v_b.id;

  if v_b.status = 'in_progress' and v_b.capster_id is not null then
    update public.capsters set status = 'available', status_updated_at = now()
    where id = v_b.capster_id and status = 'busy'
      and not exists (select 1 from public.bookings x
                      where x.capster_id = v_b.capster_id and x.status = 'in_progress');
  end if;
  return jsonb_build_object('id', v_b.id, 'status', 'cancelled');
end $$;

-- ---------------------------------------------------------------------
-- 14. RPC: CHECK-IN, TIMER (MULAI/SELESAI), NO-SHOW, WALK-IN
-- ---------------------------------------------------------------------
create or replace function public.checkin_booking(p_ref text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_tz text;
  v_queue int;
  v_ref text := trim(coalesce(p_ref, ''));
begin
  select * into v_b from public.bookings
  where qr_token = v_ref or booking_code = upper(v_ref)
  for update;
  if not found then
    raise exception 'Booking tidak ditemukan. Cek lagi kode / QR-nya.';
  end if;
  if not public.is_staff_of_branch(v_b.branch_id) then
    raise exception 'Kamu bukan staf cabang booking ini.' using errcode = '42501';
  end if;

  if v_b.status in ('checked_in', 'in_progress') then
    return jsonb_build_object('id', v_b.id, 'booking_code', v_b.booking_code, 'status', v_b.status,
      'queue_number', v_b.queue_number, 'customer_name', v_b.customer_name, 'already', true);
  end if;
  if v_b.status not in ('pending', 'confirmed') then
    raise exception 'Booking berstatus % tidak bisa check-in.', v_b.status;
  end if;

  select timezone into v_tz from public.branches where id = v_b.branch_id;
  if (v_b.scheduled_at at time zone v_tz)::date <> (now() at time zone v_tz)::date then
    raise exception 'Booking ini untuk tanggal %, bukan hari ini.',
      to_char(v_b.scheduled_at at time zone v_tz, 'DD-MM-YYYY');
  end if;

  v_queue := public.next_queue_number(v_b.branch_id);
  update public.bookings
     set status = 'checked_in', checked_in_at = now(), queue_number = v_queue
   where id = v_b.id;

  return jsonb_build_object('id', v_b.id, 'booking_code', v_b.booking_code, 'status', 'checked_in',
    'queue_number', v_queue, 'customer_name', v_b.customer_name, 'already', false);
end $$;

create or replace function public.start_booking(p_booking_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_me uuid := public.current_capster_id();
  v_admin boolean;
  v_tz text;
  v_capster uuid;
  v_now timestamptz := now();
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;

  v_admin := public.admin_can_access_branch(v_b.branch_id);
  if not v_admin then
    if v_me is null or not exists (
      select 1 from public.capsters where id = v_me and branch_id = v_b.branch_id
    ) then
      raise exception 'Kamu bukan staf cabang ini.' using errcode = '42501';
    end if;
    if v_b.capster_id is not null and v_b.capster_id <> v_me then
      raise exception 'Booking ini milik capster lain.';
    end if;
  end if;

  if v_b.status = 'in_progress' then
    return jsonb_build_object('id', v_b.id, 'status', 'in_progress', 'started_at', v_b.started_at,
      'capster_id', v_b.capster_id, 'already', true);
  end if;
  if v_b.status not in ('pending', 'confirmed', 'checked_in') then
    raise exception 'Booking berstatus % tidak bisa dimulai.', v_b.status;
  end if;

  select timezone into v_tz from public.branches where id = v_b.branch_id;
  if (v_b.scheduled_at at time zone v_tz)::date <> (v_now at time zone v_tz)::date then
    raise exception 'Booking ini bukan untuk hari ini.';
  end if;

  v_capster := coalesce(v_b.capster_id, v_me);
  if v_capster is null then
    raise exception 'Tentukan capster untuk antrian ini dulu.';
  end if;
  if exists (
    select 1 from public.bookings x
    where x.capster_id = v_capster and x.status = 'in_progress' and x.id <> v_b.id
  ) then
    raise exception 'Capster masih menangani customer lain. Selesaikan dulu.';
  end if;

  update public.bookings
     set status = 'in_progress',
         started_at = v_now,
         capster_id = v_capster,
         checked_in_at = coalesce(checked_in_at, v_now),
         queue_number = coalesce(queue_number, public.next_queue_number(v_b.branch_id))
   where id = v_b.id;

  update public.capsters set status = 'busy', status_updated_at = v_now where id = v_capster;

  return jsonb_build_object('id', v_b.id, 'status', 'in_progress', 'started_at', v_now,
    'capster_id', v_capster, 'already', false);
end $$;

-- Poin loyalty dari booking selesai (+ bonus referral untuk booking pertama).
-- Aturan: 1 poin per Rp1.000 yang dibayar x multiplier tier.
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

  select * into v_tier from public.effective_tier(v_b.customer_id);
  if found then
    v_mult := coalesce(v_tier.point_multiplier, 1);
  end if;
  v_points := floor(greatest(v_b.price - v_b.discount, 0) / 1000.0 * v_mult)::int;

  if v_points > 0 then
    insert into public.point_transactions (profile_id, branch_id, booking_id, delta, reason, note)
    values (v_b.customer_id, v_b.branch_id, v_b.id, v_points, 'booking', 'Booking ' || v_b.booking_code)
    on conflict do nothing;
    update public.bookings set points_awarded = v_points where id = v_b.id;
  end if;

  select referred_by into v_ref from public.profiles where id = v_b.customer_id;
  if v_ref is not null and not exists (
    select 1 from public.point_transactions
    where profile_id = v_b.customer_id and reason = 'referral_referee'
  ) then
    insert into public.point_transactions (profile_id, branch_id, booking_id, delta, reason, note)
    values
      (v_ref, v_b.branch_id, v_b.id, 100, 'referral_referrer', 'Bonus referral: teman pertama kali potong'),
      (v_b.customer_id, v_b.branch_id, v_b.id, 50, 'referral_referee', 'Bonus member baru via referral')
    on conflict do nothing;
  end if;

  return v_points;
end $$;

create or replace function public.finish_booking(p_booking_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_me uuid := public.current_capster_id();
  v_admin boolean;
  v_tz text;
  v_now timestamptz := now();
  v_points int := 0;
  v_started timestamptz;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;

  v_admin := public.admin_can_access_branch(v_b.branch_id);
  if not v_admin then
    if v_me is null or not exists (
      select 1 from public.capsters where id = v_me and branch_id = v_b.branch_id
    ) then
      raise exception 'Kamu bukan staf cabang ini.' using errcode = '42501';
    end if;
    if v_b.capster_id is not null and v_b.capster_id <> v_me then
      raise exception 'Booking ini milik capster lain.';
    end if;
  end if;

  if v_b.status = 'completed' then
    return jsonb_build_object('id', v_b.id, 'status', 'completed', 'points_awarded', v_b.points_awarded,
      'duration_seconds', extract(epoch from (v_b.completed_at - coalesce(v_b.started_at, v_b.completed_at)))::int,
      'already', true);
  end if;
  if v_b.status not in ('pending', 'confirmed', 'checked_in', 'in_progress') then
    raise exception 'Booking berstatus % tidak bisa diselesaikan.', v_b.status;
  end if;

  select timezone into v_tz from public.branches where id = v_b.branch_id;
  if (v_b.scheduled_at at time zone v_tz)::date > (v_now at time zone v_tz)::date then
    raise exception 'Booking ini dijadwalkan untuk hari lain.';
  end if;

  v_started := coalesce(v_b.started_at, v_now);
  update public.bookings
     set status = 'completed',
         completed_at = v_now,
         started_at = v_started,
         checked_in_at = coalesce(checked_in_at, v_started),
         capster_id = coalesce(capster_id, v_me)
   where id = v_b.id;

  v_points := public.award_booking_points(v_b.id);

  if coalesce(v_b.capster_id, v_me) is not null and not exists (
    select 1 from public.bookings x
    where x.capster_id = coalesce(v_b.capster_id, v_me) and x.status = 'in_progress'
  ) then
    update public.capsters set status = 'available', status_updated_at = v_now
    where id = coalesce(v_b.capster_id, v_me) and status = 'busy';
  end if;

  return jsonb_build_object('id', v_b.id, 'status', 'completed', 'points_awarded', v_points,
    'duration_seconds', extract(epoch from (v_now - v_started))::int, 'already', false);
end $$;

create or replace function public.mark_no_show(p_booking_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if not public.is_staff_of_branch(v_b.branch_id) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  if v_b.status not in ('pending', 'confirmed', 'checked_in') then
    raise exception 'Booking berstatus % tidak bisa ditandai no-show.', v_b.status;
  end if;
  update public.bookings set status = 'no_show' where id = v_b.id;
  return jsonb_build_object('id', v_b.id, 'status', 'no_show');
end $$;

-- Walk-in: customer datang langsung, diinput capster/admin, masuk antrian.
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

  if nullif(public.normalize_phone(p_customer_phone), '') is not null then
    select p.id into v_customer from public.profiles p
    where p.role = 'customer'
      and public.normalize_phone(p.phone) = public.normalize_phone(p_customer_phone)
    order by p.created_at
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
    branch_id, capster_id, service_id, customer_id, source, status, booking_code,
    customer_name, customer_phone, scheduled_at, duration_min, price, discount,
    notes, queue_number, checked_in_at, created_by
  ) values (
    v_branch, v_capster, p_service_id, v_customer, 'walk_in', 'checked_in', v_code,
    v_name, nullif(trim(coalesce(p_customer_phone, '')), ''), now(), v_cat.duration_min, v_cat.price, 0,
    nullif(trim(coalesce(p_notes, '')), ''), v_queue, now(), auth.uid()
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'booking_code', v_code, 'queue_number', v_queue,
    'capster_id', v_capster, 'linked_customer', v_customer is not null);
end $$;

create or replace function public.set_capster_status(
  p_status public.capster_status,
  p_capster_id uuid default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := public.current_capster_id();
  v_target uuid := coalesce(p_capster_id, v_me);
  v_branch uuid;
begin
  if v_target is null then
    raise exception 'Akun ini belum ditautkan ke data capster. Minta admin menautkan.';
  end if;
  select branch_id into v_branch from public.capsters where id = v_target;
  if not found then
    raise exception 'Capster tidak ditemukan.';
  end if;
  if v_target is distinct from v_me and not public.admin_can_access_branch(v_branch) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  update public.capsters set status = p_status, status_updated_at = now() where id = v_target;
  return jsonb_build_object('id', v_target, 'status', p_status);
end $$;

-- ---------------------------------------------------------------------
-- 15. RPC: HOME SERVICE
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
  where customer_id = v_uid and status in ('requested', 'confirmed', 'assigned', 'on_the_way');
  if v_open >= 2 then
    raise exception 'Kamu masih punya 2 request home service yang berjalan.';
  end if;

  v_total := v_cat.home_service_price * p_people_count + v_branch.home_service_fee;

  loop
    v_code := 'HS-' || public.random_code(6);
    exit when not exists (select 1 from public.home_service_requests h where h.request_code = v_code);
  end loop;

  insert into public.home_service_requests (
    branch_id, customer_id, service_id, request_code, contact_name, contact_phone, address,
    address_note, preferred_at, people_count, unit_price, travel_fee, total_price, customer_note
  ) values (
    p_branch_id, v_uid, p_service_id, v_code, trim(p_contact_name), trim(p_contact_phone), trim(p_address),
    nullif(trim(coalesce(p_address_note, '')), ''), p_preferred_at, p_people_count,
    v_cat.home_service_price, v_branch.home_service_fee, v_total,
    nullif(trim(coalesce(p_customer_note, '')), '')
  ) returning id into v_id;

  return jsonb_build_object('id', v_id, 'request_code', v_code, 'total_price', v_total);
end $$;

-- Aksi admin/capster atas request home service.
-- p_action: confirm | assign | on_the_way | complete | cancel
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
    select * into v_tier from public.effective_tier(v_r.customer_id);
    if found then
      v_mult := coalesce(v_tier.point_multiplier, 1);
    end if;
    v_points := floor(greatest(v_r.total_price - v_r.travel_fee, 0) / 1000.0 * v_mult)::int;
    update public.home_service_requests
       set status = 'completed', completed_at = now(), points_awarded = v_points
     where id = v_r.id;
    if v_points > 0 then
      insert into public.point_transactions (profile_id, branch_id, home_service_id, delta, reason, note)
      values (v_r.customer_id, v_r.branch_id, v_r.id, v_points, 'home_service', 'Home service ' || v_r.request_code)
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

create or replace function public.cancel_my_home_service(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_r public.home_service_requests%rowtype;
begin
  select * into v_r from public.home_service_requests where id = p_id for update;
  if not found or v_r.customer_id is distinct from auth.uid() then
    raise exception 'Request tidak ditemukan.';
  end if;
  if v_r.status not in ('requested', 'confirmed') then
    raise exception 'Request sudah diproses, hubungi cabang untuk membatalkan.';
  end if;
  update public.home_service_requests set status = 'cancelled', cancelled_at = now() where id = p_id;
  return jsonb_build_object('id', p_id, 'status', 'cancelled');
end $$;

-- ---------------------------------------------------------------------
-- 16. RPC: MEMBERSHIP (bayar manual, dikonfirmasi admin)
-- ---------------------------------------------------------------------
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
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Silakan masuk dulu.' using errcode = '28000';
  end if;
  select * into v_tier from public.membership_tiers where id = p_tier_id and is_active;
  if not found or v_tier.price <= 0 then
    raise exception 'Tier ini tidak bisa dibeli.';
  end if;
  if v_tier.branch_id is not null and v_tier.branch_id <> p_branch_id then
    raise exception 'Tier ini khusus cabang lain.';
  end if;
  perform 1 from public.branches where id = p_branch_id and is_active;
  if not found then
    raise exception 'Cabang tidak valid.';
  end if;
  if coalesce(p_payment_method, '') not in ('transfer', 'qris', 'cash') then
    raise exception 'Metode bayar tidak valid.';
  end if;
  if exists (select 1 from public.memberships where profile_id = v_uid and status = 'pending') then
    raise exception 'Masih ada permintaan membership yang menunggu konfirmasi.';
  end if;

  insert into public.memberships (branch_id, profile_id, tier_id, amount, payment_method, payment_reference)
  values (p_branch_id, v_uid, v_tier.id, v_tier.price, p_payment_method,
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
    -- perpanjangan: mulai setelah membership aktif terakhir habis
    select greatest(now(), coalesce(max(ends_at), now())) into v_start
    from public.memberships
    where profile_id = v_m.profile_id and status = 'active' and ends_at > now();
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

create or replace function public.cancel_my_membership_request(p_membership_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.memberships set status = 'cancelled'
  where id = p_membership_id and profile_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Permintaan tidak ditemukan atau sudah diproses.';
  end if;
  return jsonb_build_object('id', p_membership_id, 'status', 'cancelled');
end $$;

-- Posisi antrian untuk pemilik booking (atau staf): berapa orang di depan.
create or replace function public.get_queue_position(p_booking_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_tz text;
  v_start timestamptz;
  v_ahead int := 0;
  v_ahead_capster int := 0;
  v_serving int := 0;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found or (v_b.customer_id is distinct from auth.uid() and not public.is_staff_of_branch(v_b.branch_id)) then
    return null;
  end if;
  select timezone into v_tz from public.branches where id = v_b.branch_id;
  v_start := ((now() at time zone v_tz)::date)::timestamp at time zone v_tz;

  select count(*) filter (where x.status = 'in_progress')::int,
         count(*) filter (where x.status = 'checked_in' and x.queue_number < coalesce(v_b.queue_number, 2147483647))::int,
         count(*) filter (where x.status = 'checked_in' and x.capster_id = v_b.capster_id
                          and x.queue_number < coalesce(v_b.queue_number, 2147483647))::int
    into v_serving, v_ahead, v_ahead_capster
  from public.bookings x
  where x.branch_id = v_b.branch_id and x.id <> v_b.id
    and x.status in ('checked_in', 'in_progress')
    and coalesce(x.checked_in_at, x.started_at, x.created_at) >= v_start;

  return jsonb_build_object(
    'status', v_b.status, 'queue_number', v_b.queue_number,
    'ahead', v_ahead, 'ahead_same_capster', v_ahead_capster, 'in_service', v_serving,
    'started_at', v_b.started_at
  );
end $$;

-- Validasi kode referral saat daftar (anon boleh; hanya mengembalikan boolean).
create or replace function public.check_referral_code(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where referral_code = upper(trim(coalesce(p_code, '')))
  )
$$;

create or replace function public.get_my_loyalty()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'points_balance', p.points_balance,
    'lifetime_points', p.lifetime_points,
    'referral_code', p.referral_code,
    'referral_count', (select count(*) from public.profiles r where r.referred_by = p.id),
    'tier', (select to_jsonb(t) from public.effective_tier(p.id) t),
    'next_tier', (
      select jsonb_build_object('code', nt.code, 'name', nt.name, 'min_points', nt.min_points)
      from public.membership_tiers nt
      where nt.is_active and nt.min_points > p.lifetime_points
      order by nt.min_points
      limit 1
    )
  )
  from public.profiles p
  where p.id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- 17. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.branch_service_prices enable row level security;
alter table public.capsters enable row level security;
alter table public.bookings enable row level security;
alter table public.membership_tiers enable row level security;
alter table public.memberships enable row level security;
alter table public.home_service_requests enable row level security;
alter table public.point_transactions enable row level security;
alter table public.lookbook_items enable row level security;
alter table public.branch_queue_live enable row level security;

-- Katalog publik
create policy branches_read on public.branches for select to anon, authenticated
  using (is_active or public.is_admin());
create policy services_read on public.services for select to anon, authenticated
  using (is_active or public.is_admin());
create policy bsp_read on public.branch_service_prices for select to anon, authenticated
  using (true);
create policy capsters_read on public.capsters for select to anon, authenticated
  using (is_active or public.is_admin());
create policy tiers_read on public.membership_tiers for select to anon, authenticated
  using (is_active or public.is_admin());
create policy lookbook_read on public.lookbook_items for select to anon, authenticated
  using (is_published or public.is_admin());
create policy queue_live_read on public.branch_queue_live for select to anon, authenticated
  using (true);

-- Profil: diri sendiri + admin
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Booking: customer pemilik + staf cabang (admin cabang / capster cabang)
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
  using (profile_id = (select auth.uid()) or public.is_admin());

-- ---------------------------------------------------------------------
-- 18. GRANT (eksplisit, tidak bergantung default privileges)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on public.branches, public.services, public.branch_service_prices, public.capsters,
  public.membership_tiers, public.lookbook_items, public.branch_queue_live,
  public.branch_service_catalog
  to anon, authenticated;
grant select on public.profiles, public.bookings, public.memberships,
  public.home_service_requests, public.point_transactions
  to authenticated;

-- Tulis langsung dari client dikunci; mutasi lewat RPC / service role.
revoke insert, update, delete, truncate on
  public.branches, public.services, public.branch_service_prices, public.capsters,
  public.membership_tiers, public.lookbook_items, public.branch_queue_live,
  public.profiles, public.bookings, public.memberships, public.home_service_requests,
  public.point_transactions
  from anon, authenticated;
revoke select on public.profiles, public.bookings, public.memberships,
  public.home_service_requests, public.point_transactions
  from anon;
-- Customer hanya boleh ubah kolom profil yang aman (BUKAN role / branch_id / poin).
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;

grant all on all tables in schema public to service_role;

-- Fungsi internal: tidak bisa dipanggil client.
-- (random_code & normalize_phone sengaja tetap publik: murni, tanpa efek samping,
--  dan dipakai di default kolom / index ekspresi.)
revoke execute on function
  public.tg_set_updated_at(),
  public.tg_bookings_ends_at(),
  public.tg_point_tx_apply(),
  public.tg_branch_queue_row(),
  public.tg_bookings_queue_live(),
  public.handle_new_user(),
  public.handle_user_email_change(),
  public.effective_tier(uuid),
  public.next_queue_number(uuid),
  public.refresh_branch_queue_live(uuid),
  public.award_booking_points(uuid)
  from public, anon, authenticated;

-- Helper RLS dipakai di policy -> harus bisa dieksekusi role pemanggil.
grant execute on function
  public.current_role_is(public.user_role),
  public.is_admin(),
  public.is_super_admin(),
  public.admin_can_access_branch(uuid),
  public.current_capster_id(),
  public.is_staff_of_branch(uuid)
  to anon, authenticated;

-- RPC publik (anon boleh): slot, antrian, cek kode referral.
revoke execute on function
  public.get_branch_day_bookings(uuid, date),
  public.get_branch_queue_count(uuid),
  public.check_referral_code(text)
  from public;
grant execute on function
  public.get_branch_day_bookings(uuid, date),
  public.get_branch_queue_count(uuid),
  public.check_referral_code(text)
  to anon, authenticated;

-- RPC butuh login.
revoke execute on function
  public.create_booking(uuid, uuid, uuid, timestamptz, text),
  public.cancel_booking(uuid, text),
  public.checkin_booking(text),
  public.start_booking(uuid),
  public.finish_booking(uuid),
  public.mark_no_show(uuid),
  public.add_walk_in(uuid, text, text, uuid, uuid, text),
  public.set_capster_status(public.capster_status, uuid),
  public.request_home_service(uuid, uuid, timestamptz, text, text, text, int, text, text),
  public.update_home_service(uuid, text, uuid, timestamptz, int, text),
  public.cancel_my_home_service(uuid),
  public.request_membership(uuid, uuid, text, text),
  public.confirm_membership(uuid, boolean, text),
  public.cancel_my_membership_request(uuid),
  public.get_my_loyalty(),
  public.get_queue_position(uuid)
  from public, anon;
grant execute on function
  public.create_booking(uuid, uuid, uuid, timestamptz, text),
  public.cancel_booking(uuid, text),
  public.checkin_booking(text),
  public.start_booking(uuid),
  public.finish_booking(uuid),
  public.mark_no_show(uuid),
  public.add_walk_in(uuid, text, text, uuid, uuid, text),
  public.set_capster_status(public.capster_status, uuid),
  public.request_home_service(uuid, uuid, timestamptz, text, text, text, int, text, text),
  public.update_home_service(uuid, text, uuid, timestamptz, int, text),
  public.cancel_my_home_service(uuid),
  public.request_membership(uuid, uuid, text, text),
  public.confirm_membership(uuid, boolean, text),
  public.cancel_my_membership_request(uuid),
  public.get_my_loyalty(),
  public.get_queue_position(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- 19. REALTIME
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['capsters', 'bookings', 'branch_queue_live', 'home_service_requests', 'memberships'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 20. STORAGE: bucket publik "media" (foto lookbook & capster)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('media', 'media', true)
    on conflict (id) do update set public = true;

    execute $p$create policy "media admin read" on storage.objects for select to authenticated
      using (bucket_id = 'media' and public.is_admin())$p$;
    execute $p$create policy "media admin insert" on storage.objects for insert to authenticated
      with check (bucket_id = 'media' and public.is_admin())$p$;
    execute $p$create policy "media admin update" on storage.objects for update to authenticated
      using (bucket_id = 'media' and public.is_admin())$p$;
    execute $p$create policy "media admin delete" on storage.objects for delete to authenticated
      using (bucket_id = 'media' and public.is_admin())$p$;
  end if;
end $$;

notify pgrst, 'reload schema';
