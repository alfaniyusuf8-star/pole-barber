-- =====================================================================
--  PROGRAM LOYALITAS PER TOKO: STAMP dan/atau POIN & TIER
--
--  * loyalty_stamps_enabled: setiap potong selesai = 1 stamp; kartu penuh
--    (stamp_goal) -> voucher hadiah (persen diskon, opsional batas Rp).
--  * loyalty_points_enabled: sistem lama (poin, tier, membership berbayar,
--    referral). Mati -> tidak ada poin/diskon tier/membership baru.
--  Toko baru: stamp ON, poin OFF. Toko lama: dua-duanya ON (perilaku sama).
-- =====================================================================

alter table public.tenants
  add column loyalty_stamps_enabled boolean not null default true,
  add column loyalty_points_enabled boolean not null default false,
  add column stamp_goal int not null default 10 check (stamp_goal between 3 and 30),
  add column stamp_reward_label text not null default 'Gratis 1x potong'
    check (char_length(trim(stamp_reward_label)) between 3 and 60),
  add column stamp_reward_percent int not null default 100 check (stamp_reward_percent between 1 and 100),
  add column stamp_reward_max int check (stamp_reward_max is null or stamp_reward_max > 0),
  add column stamp_expiry_days int check (stamp_expiry_days is null or stamp_expiry_days between 30 and 730);

update public.tenants set loyalty_points_enabled = true;

alter table public.services add column earns_stamp boolean not null default true;

-- Voucher hadiah (kartu stamp penuh).
create table public.stamp_vouchers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  label text not null,
  percent int not null check (percent between 1 and 100),
  max_amount int check (max_amount is null or max_amount > 0),
  status text not null default 'available' check (status in ('available', 'used', 'expired')),
  used_booking_id uuid references public.bookings (id) on delete set null,
  used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index stamp_vouchers_owner_idx on public.stamp_vouchers (tenant_id, profile_id, status);
create unique index stamp_vouchers_booking_idx on public.stamp_vouchers (used_booking_id) where used_booking_id is not null;

-- 1 baris = 1 stamp (dari 1 booking selesai). voucher_id terisi saat stamp ditukar jadi voucher.
create table public.stamp_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid unique references public.bookings (id) on delete set null,
  voucher_id uuid references public.stamp_vouchers (id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index stamp_events_owner_idx on public.stamp_events (tenant_id, profile_id) where voucher_id is null;

alter table public.stamp_vouchers enable row level security;
alter table public.stamp_events enable row level security;
create policy stamp_vouchers_read on public.stamp_vouchers for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_tenant_admin(tenant_id));
create policy stamp_events_read on public.stamp_events for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_tenant_admin(tenant_id));
grant select on public.stamp_vouchers, public.stamp_events to authenticated;
revoke insert, update, delete, truncate on public.stamp_vouchers, public.stamp_events from anon, authenticated;
grant all on public.stamp_vouchers, public.stamp_events to service_role;

-- ---------------------------------------------------------------------
-- Stamp aktif (belum ditukar & belum kedaluwarsa)
-- ---------------------------------------------------------------------
create or replace function public.active_stamp_count(p_tenant uuid, p_profile uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.stamp_events
  where tenant_id = p_tenant and profile_id = p_profile and voucher_id is null
    and (expires_at is null or expires_at > now())
$$;

-- Tambah 1 stamp dari booking selesai; kartu penuh -> voucher. Mengembalikan jumlah voucher baru.
create or replace function public.award_booking_stamp(p_booking_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_t public.tenants%rowtype;
  v_earns boolean;
  v_count int;
  v_voucher uuid;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_b.customer_id is null or v_b.status <> 'completed' then
    return jsonb_build_object('stamped', false);
  end if;
  select * into v_t from public.tenants where id = v_b.tenant_id;
  if not v_t.loyalty_stamps_enabled then
    return jsonb_build_object('stamped', false);
  end if;
  select earns_stamp into v_earns from public.services where id = v_b.service_id;
  -- Potong gratis pakai voucher tidak menghasilkan stamp baru.
  if not coalesce(v_earns, false)
     or exists (select 1 from public.stamp_vouchers where used_booking_id = v_b.id) then
    return jsonb_build_object('stamped', false);
  end if;
  perform public.ensure_member(v_b.tenant_id, v_b.customer_id, null);

  insert into public.stamp_events (tenant_id, profile_id, booking_id, expires_at)
  values (v_b.tenant_id, v_b.customer_id, v_b.id,
          case when v_t.stamp_expiry_days is null then null else now() + make_interval(days => v_t.stamp_expiry_days) end)
  on conflict (booking_id) do nothing;
  if not found then
    return jsonb_build_object('stamped', false, 'count', public.active_stamp_count(v_b.tenant_id, v_b.customer_id),
      'goal', v_t.stamp_goal);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('stamp:' || v_b.tenant_id || v_b.customer_id, 0));
  v_count := public.active_stamp_count(v_b.tenant_id, v_b.customer_id);
  if v_count >= v_t.stamp_goal then
    insert into public.stamp_vouchers (tenant_id, profile_id, label, percent, max_amount, expires_at)
    values (v_b.tenant_id, v_b.customer_id, v_t.stamp_reward_label, v_t.stamp_reward_percent, v_t.stamp_reward_max,
            case when v_t.stamp_expiry_days is null then null else now() + make_interval(days => v_t.stamp_expiry_days) end)
    returning id into v_voucher;
    update public.stamp_events set voucher_id = v_voucher
    where id in (
      select id from public.stamp_events
      where tenant_id = v_b.tenant_id and profile_id = v_b.customer_id and voucher_id is null
        and (expires_at is null or expires_at > now())
      order by created_at
      limit v_t.stamp_goal
    );
    v_count := public.active_stamp_count(v_b.tenant_id, v_b.customer_id);
  end if;
  return jsonb_build_object('stamped', true, 'count', v_count, 'goal', v_t.stamp_goal, 'voucher', v_voucher is not null);
end $$;

-- ---------------------------------------------------------------------
-- Pakai voucher pada booking: pemilik booking (sebelum dimulai) atau staf
-- cabang (mis. walk-in). p_voucher_id null = voucher tersedia paling lama.
-- ---------------------------------------------------------------------
create or replace function public.redeem_voucher(p_booking_id uuid, p_voucher_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b public.bookings%rowtype;
  v_v public.stamp_vouchers%rowtype;
  v_cut int;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if not (v_b.customer_id = auth.uid() or public.is_staff_of_branch(v_b.branch_id)) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  if v_b.customer_id is null then
    raise exception 'Booking ini belum tertaut ke akun pelanggan.';
  end if;
  if v_b.status not in ('pending', 'confirmed', 'checked_in', 'in_progress') then
    raise exception 'Voucher hanya bisa dipakai untuk booking yang belum selesai.';
  end if;
  if exists (select 1 from public.stamp_vouchers where used_booking_id = v_b.id) then
    raise exception 'Booking ini sudah memakai voucher.';
  end if;

  select * into v_v from public.stamp_vouchers
  where tenant_id = v_b.tenant_id and profile_id = v_b.customer_id and status = 'available'
    and (expires_at is null or expires_at > now())
    and (p_voucher_id is null or id = p_voucher_id)
  order by created_at
  limit 1
  for update;
  if not found then
    raise exception 'Voucher tidak tersedia.';
  end if;

  v_cut := floor(v_b.price * v_v.percent / 100.0)::int;
  if v_v.max_amount is not null then
    v_cut := least(v_cut, v_v.max_amount);
  end if;
  update public.bookings set discount = greatest(discount, least(v_cut, price)) where id = v_b.id;
  update public.stamp_vouchers set status = 'used', used_booking_id = v_b.id, used_at = now() where id = v_v.id;
  select * into v_b from public.bookings where id = p_booking_id;
  return jsonb_build_object('voucher_id', v_v.id, 'label', v_v.label, 'discount', v_b.discount,
    'total', v_b.price - v_b.discount);
end $$;

-- Booking dibatalkan -> voucher kembali bisa dipakai.
create or replace function public.tg_release_voucher()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.stamp_vouchers
     set status = 'available', used_booking_id = null, used_at = null
   where used_booking_id = new.id and status = 'used';
  return null;
end $$;
create trigger bookings_release_voucher
  after update of status on public.bookings
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  execute function public.tg_release_voucher();

-- Membership berbayar hanya kalau toko memakai poin & tier.
create or replace function public.tg_membership_requires_points()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tenants where id = new.tenant_id and loyalty_points_enabled) then
    raise exception 'Barbershop ini tidak memakai program membership.';
  end if;
  return new;
end $$;
create trigger memberships_requires_points before insert on public.memberships
  for each row execute function public.tg_membership_requires_points();

-- Tier/diskon hanya berlaku kalau poin & tier aktif.
create or replace function public.effective_tier(p_tenant uuid, p_profile uuid)
returns table (
  tier_id uuid, tier_code text, tier_name text, discount_percent int,
  point_multiplier numeric, via text, membership_ends_at timestamptz, sort_order int
)
language sql stable security definer set search_path = '' as $$
  with enabled as (
    select loyalty_points_enabled as on_ from public.tenants where id = p_tenant
  ),
  m as (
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
  from candidates c, enabled e
  where e.on_
  order by c.sort_order desc, (c.via = 'membership') desc
  limit 1
$$;

-- Poin (+ referral) hanya kalau aktif; stamp diproses di sini juga (dipanggil finish_booking).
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
  perform public.award_booking_stamp(v_b.id);
  if v_b.points_awarded > 0 then
    return v_b.points_awarded;
  end if;
  if not exists (select 1 from public.tenants where id = v_b.tenant_id and loyalty_points_enabled) then
    return 0;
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

-- finish_booking: sama seperti sebelumnya + info stamp untuk toast konsol capster.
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
  v_stamp jsonb;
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

  if v_b.customer_id is not null and exists (select 1 from public.stamp_events where booking_id = v_b.id) then
    select jsonb_build_object(
      'count', public.active_stamp_count(v_b.tenant_id, v_b.customer_id),
      'goal', t.stamp_goal,
      'voucher', exists (select 1 from public.stamp_events e where e.booking_id = v_b.id and e.voucher_id is not null)
    ) into v_stamp
    from public.tenants t where t.id = v_b.tenant_id;
  end if;

  return jsonb_build_object('id', v_b.id, 'status', 'completed', 'points_awarded', v_points,
    'duration_seconds', extract(epoch from (v_now - v_started))::int, 'already', false, 'stamp', v_stamp);
end $$;

-- Ringkasan stamp milik user di toko ini (kartu + voucher).
create or replace function public.get_my_stamps(p_tenant_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', t.loyalty_stamps_enabled,
    'goal', t.stamp_goal,
    'reward_label', t.stamp_reward_label,
    'count', case when auth.uid() is null then 0 else public.active_stamp_count(t.id, auth.uid()) end,
    'vouchers', coalesce((
      select jsonb_agg(jsonb_build_object('id', v.id, 'label', v.label, 'percent', v.percent,
               'max_amount', v.max_amount, 'expires_at', v.expires_at) order by v.created_at)
      from public.stamp_vouchers v
      where v.tenant_id = t.id and v.profile_id = auth.uid() and v.status = 'available'
        and (v.expires_at is null or v.expires_at > now())
    ), '[]'::jsonb)
  )
  from public.tenants t
  where t.id = p_tenant_id
$$;

revoke execute on function
  public.award_booking_stamp(uuid),
  public.active_stamp_count(uuid, uuid),
  public.tg_release_voucher(),
  public.tg_membership_requires_points()
  from public, anon, authenticated;
revoke execute on function public.redeem_voucher(uuid, uuid), public.get_my_stamps(uuid) from public, anon;
grant execute on function public.redeem_voucher(uuid, uuid), public.get_my_stamps(uuid) to authenticated;

notify pgrst, 'reload schema';
