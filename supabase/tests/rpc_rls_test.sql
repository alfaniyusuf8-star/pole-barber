-- =====================================================================
--  TES RPC + RLS — HANYA UNTUK DATABASE LOKAL / STAGING.
--  Semua berjalan di dalam satu transaksi lalu ROLLBACK (tidak ada data
--  yang tersisa). Butuh migrasi + seed sudah terpasang.
--
--  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rpc_rls_test.sql
-- =====================================================================
\set QUIET on
begin;

create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then
    raise exception 'ASSERT GAGAL: %', msg;
  end if;
  raise notice 'ok - %', msg;
end $$;

create function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aud', 'authenticated')::text, true);
end $$;

create function pg_temp.tomorrow_at(p_tz text, p_time time) returns timestamptz language sql as $$
  select (((now() at time zone p_tz)::date + 1) + p_time) at time zone p_tz
$$;


-- ---------------------------------------------------------------------
-- Setup akun uji (langsung ke auth.users -> trigger membuat profiles)
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'owner@test.local', '{"full_name":"Owner Super"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'admin.kemang@test.local', '{"full_name":"Admin Kemang"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'raka@test.local', '{"full_name":"Raka Login"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
   'gilang@test.local', '{"full_name":"Gilang Login"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000011', 'authenticated', 'authenticated',
   'cust1@test.local', '{"full_name":"Customer Satu","phone":"0812-1111-2222","tenant_id":"0a000000-0000-4000-8000-000000000001"}', now(), now());

insert into public.tenant_members (tenant_id, profile_id, role, branch_id, referral_code) values
  ('0a000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin', null, 'OWNERP1'),
  ('0a000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'admin', '11111111-1111-4111-8111-000000000001', 'ADMKMG1'),
  ('0a000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000003', 'capster', '11111111-1111-4111-8111-000000000001', 'RAKA001'),
  ('0a000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000004', 'capster', '11111111-1111-4111-8111-000000000002', 'GILANG1');
update public.capsters set profile_id = 'aaaaaaaa-0000-4000-8000-000000000003'
  where id = '33333333-3333-4333-8333-000000000001';
update public.capsters set profile_id = 'aaaaaaaa-0000-4000-8000-000000000004'
  where id = '33333333-3333-4333-8333-000000000004';

-- cust2 daftar pakai kode referral cust1; cust3 tanpa referral
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000012', 'authenticated', 'authenticated',
  'cust2@test.local',
  json_build_object('full_name', 'Customer Dua', 'phone', '+62 813 3333 4444', 'tenant_id', '0a000000-0000-4000-8000-000000000001',
                    'referral_code', lower(referral_code))::jsonb, now(), now()
from public.tenant_members where profile_id = 'aaaaaaaa-0000-4000-8000-000000000011';
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000013', 'authenticated', 'authenticated',
  'cust3@test.local', '{"full_name":"Customer Tiga","tenant_id":"0a000000-0000-4000-8000-000000000001"}', now(), now());

select pg_temp.ok((select count(*) from public.profiles where email like '%@test.local') = 7, 'trigger membuat 7 profil');
select pg_temp.ok((select count(*) from public.tenant_members where tenant_id = '0a000000-0000-4000-8000-000000000001'
  and profile_id in ('aaaaaaaa-0000-4000-8000-000000000011', 'aaaaaaaa-0000-4000-8000-000000000012',
                     'aaaaaaaa-0000-4000-8000-000000000013') and role = 'customer') = 3,
  'daftar dari situs toko -> otomatis jadi customer toko tsb');
select pg_temp.ok((select referred_by from public.tenant_members where tenant_id = '0a000000-0000-4000-8000-000000000001'
  and profile_id = 'aaaaaaaa-0000-4000-8000-000000000012') = 'aaaaaaaa-0000-4000-8000-000000000011',
  'referral code (case-insensitive) tercatat per toko');
select pg_temp.ok((select length(referral_code) = 7 from public.tenant_members
  where profile_id = 'aaaaaaaa-0000-4000-8000-000000000013'), 'referral code 7 karakter');

-- ---------------------------------------------------------------------
-- ANON
-- ---------------------------------------------------------------------
set local role anon;
select pg_temp.ok((select count(*) from public.branches where tenant_id = '0a000000-0000-4000-8000-000000000001') = 3, 'anon bisa baca cabang');
select pg_temp.ok((select count(*) from public.capsters where tenant_id = '0a000000-0000-4000-8000-000000000001') = 9, 'anon bisa baca capster (status board)');
select pg_temp.ok((select count(*) from public.branch_service_catalog where branch_id = '11111111-1111-4111-8111-000000000001') = 8,
  'anon bisa baca katalog harga per cabang');
select pg_temp.ok((select price from public.branch_service_catalog
  where branch_id = '11111111-1111-4111-8111-000000000002' and slug = 'signature-cut') = 75000,
  'harga Signature Cut di Dago = 75.000 (override cabang)');
select pg_temp.ok((select price from public.branch_service_catalog
  where branch_id = '11111111-1111-4111-8111-000000000003' and slug = 'classic-cut') = 60000,
  'harga Classic Cut di Seminyak = base price 60.000');
select pg_temp.ok(not exists (select 1 from public.branch_service_catalog
  where branch_id = '11111111-1111-4111-8111-000000000003' and slug = 'kids-cut'), 'Kids Cut dinonaktifkan di Seminyak');
select pg_temp.ok((select count(*) from public.get_branch_queue_count('0a000000-0000-4000-8000-000000000001')) = 3, 'anon: get_branch_queue_count semua cabang toko');
select pg_temp.ok((select count(*) from public.get_branch_queue_count()) = 0, 'get_branch_queue_count tanpa toko/cabang tidak membuka semua toko');
select pg_temp.ok((select count(*) from public.get_branch_day_bookings('11111111-1111-4111-8111-000000000001', current_date)) >= 0,
  'anon: get_branch_day_bookings bisa dipanggil');
do $$ begin
  perform count(*) from public.bookings;
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: anon bisa baca bookings'; end if;
  raise notice 'ok - anon ditolak baca bookings (%)', sqlerrm;
end $$;
do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', null, now() + interval '1 day');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: anon bisa create_booking'; end if;
  raise notice 'ok - anon ditolak create_booking (%)', sqlerrm;
end $$;
reset role;

-- ---------------------------------------------------------------------
-- CUSTOMER 1: booking online, slot, validasi
-- ---------------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000011');
set local role authenticated;

select pg_temp.ok((select count(*) from public.profiles) = 1, 'customer hanya lihat profilnya sendiri (tanpa rekursi RLS)');

select set_config('test.b1', (public.create_booking(
  '11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001',
  '33333333-3333-4333-8333-000000000001', pg_temp.tomorrow_at('Asia/Jakarta', '11:00'), 'Tipis samping')) ->> 'id', true);
select pg_temp.ok((select booking_code like 'BRB-%' and length(booking_code) = 10 and length(qr_token) = 32
  and price = 95000 and discount = 0 and status = 'confirmed' and customer_name = 'Customer Satu'
  from public.bookings where id = current_setting('test.b1')::uuid), 'create_booking: kode, QR token, harga cabang');
select pg_temp.ok((select ends_at - scheduled_at = interval '45 minutes' from public.bookings
  where id = current_setting('test.b1')::uuid), 'ends_at dihitung dari durasi layanan');

do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000002',
    '33333333-3333-4333-8333-000000000001', pg_temp.tomorrow_at('Asia/Jakarta', '11:30'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%baru saja terisi%' then raise exception 'ASSERT GAGAL: overlap tidak ditolak (%)', sqlerrm; end if;
  raise notice 'ok - slot bertabrakan ditolak';
end $$;
do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000002',
    null, pg_temp.tomorrow_at('Asia/Jakarta', '11:15'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%slot 30 menit%' then raise exception 'ASSERT GAGAL: slot tidak sejajar (%)', sqlerrm; end if;
  raise notice 'ok - jam di luar grid slot ditolak';
end $$;
do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001',
    null, pg_temp.tomorrow_at('Asia/Jakarta', '21:30'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%jam operasional%' then raise exception 'ASSERT GAGAL: jam tutup (%)', sqlerrm; end if;
  raise notice 'ok - layanan melewati jam tutup ditolak';
end $$;
do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001',
    null, now() - interval '1 hour');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%sudah lewat%' then raise exception 'ASSERT GAGAL: jam lewat (%)', sqlerrm; end if;
  raise notice 'ok - jam yang sudah lewat ditolak';
end $$;
do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000006',
    null, pg_temp.tomorrow_at('Asia/Makassar', '12:00'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%tidak tersedia%' then raise exception 'ASSERT GAGAL: layanan nonaktif (%)', sqlerrm; end if;
  raise notice 'ok - layanan nonaktif di cabang ditolak';
end $$;

-- 12:00 dengan Raka boleh (booking 11:00 selesai 11:45)
select pg_temp.ok((public.create_booking('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000004',
  '33333333-3333-4333-8333-000000000001', pg_temp.tomorrow_at('Asia/Jakarta', '12:00'))) ? 'booking_code',
  'slot setelah booking sebelumnya selesai diterima');
-- cabang Bali (WITA): jam lokal 10:00 valid
select set_config('test.b_bali', (public.create_booking('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000009',
  null, pg_temp.tomorrow_at('Asia/Makassar', '10:00'))) ->> 'id', true);
select pg_temp.ok((select (scheduled_at at time zone 'Asia/Makassar')::time = '10:00' and price = 150000
  from public.bookings where id = current_setting('test.b_bali')::uuid), 'zona waktu cabang Bali (WITA) dihormati');
do $$ begin
  perform public.create_booking('11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000001',
    null, pg_temp.tomorrow_at('Asia/Jakarta', '15:00'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%3 booking aktif%' then raise exception 'ASSERT GAGAL: limit booking aktif (%)', sqlerrm; end if;
  raise notice 'ok - maksimal 3 booking aktif per customer';
end $$;

select pg_temp.ok((select count(*) from public.bookings) = 3, 'customer melihat 3 booking miliknya');
select pg_temp.ok((select count(*) from public.get_branch_day_bookings('11111111-1111-4111-8111-000000000001',
  ((now() at time zone 'Asia/Jakarta')::date + 1))) = 2, 'get_branch_day_bookings mengembalikan slot terisi');

do $$ begin
  update public.tenant_members set role = 'admin' where profile_id = auth.uid();
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: customer bisa ubah role'; end if;
  raise notice 'ok - customer tidak bisa ubah role (%)', sqlerrm;
end $$;
do $$ begin
  update public.tenant_members set points_balance = 99999 where profile_id = auth.uid();
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: customer bisa ubah poin'; end if;
  raise notice 'ok - customer tidak bisa ubah poin sendiri';
end $$;
do $$ begin
  update public.profiles set is_platform_admin = true where id = auth.uid();
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: customer bisa jadi admin platform'; end if;
  raise notice 'ok - customer tidak bisa jadi admin platform';
end $$;
do $$ begin
  update public.bookings set price = 1 where customer_id = auth.uid();
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: customer bisa ubah harga booking'; end if;
  raise notice 'ok - customer tidak bisa update bookings langsung';
end $$;
update public.profiles set full_name = 'Customer Satu Baru' where id = auth.uid();
select pg_temp.ok((select full_name from public.profiles where id = auth.uid()) = 'Customer Satu Baru', 'customer bisa ubah nama');
do $$ begin
  perform * from public.effective_tier('0a000000-0000-4000-8000-000000000001', auth.uid());
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: effective_tier terbuka'; end if;
  raise notice 'ok - fungsi internal effective_tier tertutup';
end $$;
select pg_temp.ok((public.get_my_loyalty('0a000000-0000-4000-8000-000000000001') -> 'tier' ->> 'tier_code') = 'bronze', 'get_my_loyalty: tier awal bronze');
reset role;

-- customer 3 tidak bisa melihat booking customer 1; cancel milik orang lain ditolak
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000013');
set local role authenticated;
select pg_temp.ok((select count(*) from public.bookings) = 0, 'customer lain tidak melihat booking cust1');
do $$ begin
  perform public.cancel_booking(current_setting('test.b1')::uuid);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: cancel milik orang (%)', sqlerrm; end if;
  raise notice 'ok - tidak bisa membatalkan booking orang lain';
end $$;
-- "siapa saja" di jam yang sama dengan booking Raka -> dapat capster lain
select set_config('test.b_any', (public.create_booking('11111111-1111-4111-8111-000000000001',
  '22222222-2222-4222-8222-000000000002', null, pg_temp.tomorrow_at('Asia/Jakarta', '11:00'))) ->> 'id', true);
select pg_temp.ok((select capster_id <> '33333333-3333-4333-8333-000000000001' from public.bookings
  where id = current_setting('test.b_any')::uuid), '"siapa saja" memilih capster lain yang kosong');
reset role;

-- ---------------------------------------------------------------------
-- CAPSTER RAKA (Kemang): status, walk-in, timer, poin
-- ---------------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;
select pg_temp.ok(public.current_capster_id() = '33333333-3333-4333-8333-000000000001', 'akun capster tertaut ke data capster');
select pg_temp.ok((select count(*) from public.bookings where branch_id = '11111111-1111-4111-8111-000000000001') = 3,
  'capster melihat booking cabangnya');
select pg_temp.ok((select count(*) from public.bookings where branch_id <> '11111111-1111-4111-8111-000000000001') = 0,
  'capster tidak melihat booking cabang lain');
select public.set_capster_status('break');
select pg_temp.ok((select status from public.capsters where id = '33333333-3333-4333-8333-000000000001') = 'break',
  'capster ubah status sendiri');
do $$ begin
  perform public.set_capster_status('off', '33333333-3333-4333-8333-000000000002');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: ubah status capster lain (%)', sqlerrm; end if;
  raise notice 'ok - capster tidak bisa ubah status capster lain';
end $$;

-- walk-in, nomor HP cocok dengan cust1 -> tertaut akun -> dapat poin
select set_config('test.w1', (public.add_walk_in('22222222-2222-4222-8222-000000000002', 'Budi Walk-in', '0812 1111 2222')) ->> 'id', true);
select pg_temp.ok((select source = 'walk_in' and status = 'checked_in' and queue_number = 1
  and capster_id = '33333333-3333-4333-8333-000000000001' and customer_id = 'aaaaaaaa-0000-4000-8000-000000000011'
  and price = 65000 from public.bookings where id = current_setting('test.w1')::uuid),
  'walk-in masuk antrian #1, tertaut ke akun via nomor HP');
select pg_temp.ok((select waiting from public.get_branch_queue_count(null, '11111111-1111-4111-8111-000000000001')) = 1,
  'antrian live: 1 menunggu');
select pg_temp.ok((select waiting from public.branch_queue_live where branch_id = '11111111-1111-4111-8111-000000000001') = 1,
  'tabel realtime branch_queue_live ikut ter-update');

select public.start_booking(current_setting('test.w1')::uuid);
select pg_temp.ok((select status = 'in_progress' and started_at is not null from public.bookings
  where id = current_setting('test.w1')::uuid), 'tombol Mulai: status in_progress + started_at');
select pg_temp.ok((select status from public.capsters where id = '33333333-3333-4333-8333-000000000001') = 'busy',
  'capster otomatis jadi sibuk');
select pg_temp.ok((select in_service from public.branch_queue_live where branch_id = '11111111-1111-4111-8111-000000000001') = 1,
  'antrian live: 1 sedang dilayani');

select set_config('test.w2', (public.add_walk_in('22222222-2222-4222-8222-000000000004', 'Andi', null)) ->> 'id', true);
select pg_temp.ok((select queue_number from public.bookings where id = current_setting('test.w2')::uuid) = 2, 'walk-in kedua antrian #2');
do $$ begin
  perform public.start_booking(current_setting('test.w2')::uuid);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%masih menangani%' then raise exception 'ASSERT GAGAL: dua timer jalan (%)', sqlerrm; end if;
  raise notice 'ok - capster tidak bisa menjalankan dua timer sekaligus';
end $$;

select set_config('test.fin', public.finish_booking(current_setting('test.w1')::uuid)::text, true);
select pg_temp.ok((current_setting('test.fin')::jsonb ->> 'points_awarded')::int = 65, 'Selesai: 65 poin (Rp65.000 x1.0)');
select pg_temp.ok((select count(*) from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000011') = 0, 'capster tidak melihat profil customer');
select pg_temp.ok((select status from public.capsters where id = '33333333-3333-4333-8333-000000000001') = 'available',
  'capster kembali kosong setelah selesai');
select pg_temp.ok((public.finish_booking(current_setting('test.w1')::uuid) ->> 'already')::boolean, 'Selesai idempoten');
reset role;
select pg_temp.ok((select points_balance = 65 and lifetime_points = 65 from public.tenant_members
  where tenant_id = '0a000000-0000-4000-8000-000000000001' and profile_id = 'aaaaaaaa-0000-4000-8000-000000000011'), 'saldo poin customer bertambah sekali saja');

-- ---------------------------------------------------------------------
-- REFERRAL: cust2 (direferensikan cust1) potong pertama kali
-- ---------------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('test.w3', (public.add_walk_in('22222222-2222-4222-8222-000000000001', '', '0813-3333-4444')) ->> 'id', true);
select public.start_booking(current_setting('test.w3')::uuid);
select public.finish_booking(current_setting('test.w3')::uuid);
select set_config('test.w4', (public.add_walk_in('22222222-2222-4222-8222-000000000004', 'Customer Dua', '081333334444')) ->> 'id', true);
select public.finish_booking(current_setting('test.w4')::uuid);
reset role;
select pg_temp.ok((select customer_name from public.bookings where id = current_setting('test.w3')::uuid) = 'Customer Dua',
  'walk-in tanpa nama memakai nama akun');
select pg_temp.ok((select points_balance from public.tenant_members where tenant_id = '0a000000-0000-4000-8000-000000000001'
  and profile_id = 'aaaaaaaa-0000-4000-8000-000000000012') = 95 + 50 + 45,
  'cust2: poin booking + bonus referee 50 (sekali)');
select pg_temp.ok((select points_balance from public.tenant_members where tenant_id = '0a000000-0000-4000-8000-000000000001'
  and profile_id = 'aaaaaaaa-0000-4000-8000-000000000011') = 65 + 100,
  'cust1: bonus referrer 100 (sekali)');

-- ---------------------------------------------------------------------
-- CHECK-IN via QR (booking online hari ini)
-- ---------------------------------------------------------------------
insert into public.bookings (id, branch_id, capster_id, service_id, customer_id, source, status, customer_name,
  scheduled_at, duration_min, price)
values ('bbbbbbbb-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000001',
  '22222222-2222-4222-8222-000000000002', 'aaaaaaaa-0000-4000-8000-000000000013', 'online', 'confirmed', 'Customer Tiga',
  date_trunc('minute', now()), 30, 65000);

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000004'); -- capster Dago
set local role authenticated;
do $$ begin
  perform public.checkin_booking((select qr_token from public.bookings where id = 'bbbbbbbb-0000-4000-8000-000000000001'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: capster cabang lain bisa check-in'; end if;
  raise notice 'ok - staf cabang lain tidak bisa check-in (%)', sqlerrm;
end $$;
reset role;

select set_config('test.qr', qr_token, true) from public.bookings where id = 'bbbbbbbb-0000-4000-8000-000000000001';
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('test.ci', public.checkin_booking(current_setting('test.qr'))::text, true);
select pg_temp.ok((current_setting('test.ci')::jsonb ->> 'status') = 'checked_in'
  and (current_setting('test.ci')::jsonb ->> 'queue_number')::int = 5, 'check-in QR: status checked_in, antrian #5');
select pg_temp.ok((public.checkin_booking(current_setting('test.qr')) ->> 'already')::boolean, 'scan ulang QR tidak dobel');
select pg_temp.ok((public.checkin_booking(lower((select booking_code from public.bookings
  where id = 'bbbbbbbb-0000-4000-8000-000000000001'))) ->> 'already')::boolean, 'check-in pakai kode booking manual');
do $$ begin
  perform public.checkin_booking((select booking_code from public.bookings where id = current_setting('test.b1')::uuid));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%bukan hari ini%' then raise exception 'ASSERT GAGAL: check-in besok (%)', sqlerrm; end if;
  raise notice 'ok - booking untuk besok tidak bisa check-in hari ini';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- ADMIN CABANG & MEMBERSHIP (manual confirm)
-- ---------------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000013');
set local role authenticated;
select set_config('test.m1', (public.request_membership('44444444-4444-4444-8444-000000000003',
  '11111111-1111-4111-8111-000000000001', 'transfer', 'BCA a.n. Tiga')) ->> 'id', true);
do $$ begin
  perform public.request_membership('44444444-4444-4444-8444-000000000002', '11111111-1111-4111-8111-000000000001');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%menunggu konfirmasi%' then raise exception 'ASSERT GAGAL: pending ganda (%)', sqlerrm; end if;
  raise notice 'ok - hanya satu permintaan membership pending';
end $$;
do $$ begin
  perform public.request_membership('44444444-4444-4444-8444-000000000001', '11111111-1111-4111-8111-000000000001');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%tidak bisa dibeli%' then raise exception 'ASSERT GAGAL: bronze dibeli (%)', sqlerrm; end if;
  raise notice 'ok - tier gratis tidak bisa dibeli';
end $$;
reset role;

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000004'); -- capster bukan admin
set local role authenticated;
do $$ begin
  perform public.confirm_membership(current_setting('test.m1')::uuid, true);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: capster konfirmasi (%)', sqlerrm; end if;
  raise notice 'ok - capster tidak bisa konfirmasi membership';
end $$;
reset role;

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002'); -- admin Kemang
set local role authenticated;
select pg_temp.ok((select count(*) from public.bookings where branch_id = '11111111-1111-4111-8111-000000000003') = 0,
  'admin cabang Kemang tidak melihat booking Seminyak');
select pg_temp.ok((select count(*) from public.bookings where branch_id = '11111111-1111-4111-8111-000000000001') >= 5,
  'admin cabang Kemang melihat booking Kemang');
select pg_temp.ok((select count(*) from public.profiles) >= 7, 'admin bisa membaca semua profil (tanpa rekursi)');
select pg_temp.ok((public.confirm_membership(current_setting('test.m1')::uuid, true) ->> 'status') = 'active',
  'admin konfirmasi manual -> membership aktif');
select public.set_capster_status('off', '33333333-3333-4333-8333-000000000002');
select pg_temp.ok((select status from public.capsters where id = '33333333-3333-4333-8333-000000000002') = 'off',
  'admin cabang bisa ubah status capster cabangnya');
do $$ begin
  perform public.set_capster_status('off', '33333333-3333-4333-8333-000000000004');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: admin cabang lain (%)', sqlerrm; end if;
  raise notice 'ok - admin cabang tidak bisa ubah capster cabang lain';
end $$;
reset role;

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000013');
set local role authenticated;
select pg_temp.ok((public.get_my_loyalty('0a000000-0000-4000-8000-000000000001') -> 'tier' ->> 'tier_code') = 'gold', 'tier efektif Gold via membership');
select set_config('test.b_gold', (public.create_booking('11111111-1111-4111-8111-000000000001',
  '22222222-2222-4222-8222-000000000001', null, pg_temp.tomorrow_at('Asia/Jakarta', '16:00'))) ->> 'id', true);
select pg_temp.ok((select discount = 9500 from public.bookings where id = current_setting('test.b_gold')::uuid),
  'diskon Gold 10% diterapkan otomatis (95.000 -> potongan 9.500)');
select pg_temp.ok((public.cancel_booking(current_setting('test.b_gold')::uuid) ->> 'status') = 'cancelled',
  'customer membatalkan booking sendiri');
do $$ begin
  perform public.cancel_booking(current_setting('test.b_gold')::uuid);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%tidak bisa dibatalkan%' then raise exception 'ASSERT GAGAL: batal dua kali (%)', sqlerrm; end if;
  raise notice 'ok - booking batal tidak bisa dibatalkan lagi';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- HOME SERVICE
-- ---------------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000011');
set local role authenticated;
select set_config('test.hs', public.request_home_service('11111111-1111-4111-8111-000000000001',
  '22222222-2222-4222-8222-000000000001', pg_temp.tomorrow_at('Asia/Jakarta', '14:00'),
  'Jl. Bangka Raya No. 5, Mampang Prapatan', 'Customer Satu', '081211112222', 2)::text, true);
select pg_temp.ok((current_setting('test.hs')::jsonb ->> 'total_price')::int = 140000 * 2 + 35000,
  'harga home service = harga khusus x orang + biaya transport cabang');
do $$ begin
  perform public.request_home_service('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000001',
    pg_temp.tomorrow_at('Asia/Makassar', '14:00'), 'Jl. Kayu Aya No. 1, Seminyak', 'X', '0812');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%belum melayani home service%' then raise exception 'ASSERT GAGAL: cabang tanpa HS (%)', sqlerrm; end if;
  raise notice 'ok - cabang tanpa home service menolak request';
end $$;
reset role;

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002'); -- admin Kemang
set local role authenticated;
select public.update_home_service((current_setting('test.hs')::jsonb ->> 'id')::uuid, 'assign',
  '33333333-3333-4333-8333-000000000001', null, 300000, 'Diskon langganan');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003'); -- capster Raka (yang di-assign)
set local role authenticated;
select pg_temp.ok((select count(*) from public.home_service_requests) = 1, 'capster melihat job home service yang di-assign');
select public.update_home_service((current_setting('test.hs')::jsonb ->> 'id')::uuid, 'on_the_way');
select pg_temp.ok((public.update_home_service((current_setting('test.hs')::jsonb ->> 'id')::uuid, 'complete')
  ->> 'points_awarded')::int = 265, 'home service selesai: poin dari (300.000 - 35.000)');
reset role;

-- ---------------------------------------------------------------------
-- NO-SHOW & LAIN-LAIN
-- ---------------------------------------------------------------------
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;
select pg_temp.ok((public.mark_no_show(current_setting('test.w2')::uuid) ->> 'status') = 'no_show', 'tandai no-show');
reset role;

select pg_temp.ok(exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'media tenant admin insert'),
  'policy upload storage per toko terpasang');
select pg_temp.ok((select count(*) from pg_publication_tables where pubname = 'supabase_realtime') = 5,
  'publication realtime berisi 5 tabel');

-- =====================================================================
--  ISOLASI ANTAR TOKO: toko kedua "kings" dengan data sendiri
-- =====================================================================
insert into public.tenants (id, slug, name, short_name, status)
values ('0b000000-0000-4000-8000-000000000002', 'kings', 'Kings Barber', 'KINGS', 'active');
insert into public.branches (tenant_id, id, slug, name, timezone, open_time, close_time, home_service_enabled)
values ('0b000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 'kemang', 'Kings Kemang',
        'Asia/Jakarta', '08:00', '22:00', false);
insert into public.services (tenant_id, id, slug, name, duration_min, base_price)
values ('0b000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-0000000000a1', 'signature-cut', 'Kings Cut', 30, 50000);
insert into public.capsters (id, branch_id, slug, name, status)
values ('b2000000-0000-4000-8000-0000000000c1', 'b2000000-0000-4000-8000-000000000001', 'raka', 'Raka Kings', 'available');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000021', 'authenticated', 'authenticated',
   'owner.kings@test.local', '{"full_name":"Owner Kings"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000022', 'authenticated', 'authenticated',
   'cust.kings@test.local',
   json_build_object('full_name', 'Pelanggan Kings', 'phone', '0812-1111-2222',
     'tenant_id', '0b000000-0000-4000-8000-000000000002',
     -- kode referral milik toko pole TIDAK berlaku di toko kings
     'referral_code', (select referral_code from public.tenant_members where profile_id = 'aaaaaaaa-0000-4000-8000-000000000011'))::jsonb,
   now(), now());
insert into public.tenant_members (tenant_id, profile_id, role, referral_code)
values ('0b000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000021', 'admin', 'OWNERK1');

select pg_temp.ok((select count(*) from public.branch_queue_live where tenant_id = '0b000000-0000-4000-8000-000000000002') = 1,
  'cabang toko baru otomatis punya baris antrian live (tenant_id terisi otomatis)');
select pg_temp.ok((select tenant_id from public.capsters where id = 'b2000000-0000-4000-8000-0000000000c1')
  = '0b000000-0000-4000-8000-000000000002', 'tenant_id capster diisi otomatis dari cabangnya');
select pg_temp.ok((select referred_by is null from public.tenant_members
  where tenant_id = '0b000000-0000-4000-8000-000000000002' and profile_id = 'aaaaaaaa-0000-4000-8000-000000000022'),
  'kode referral toko lain tidak berlaku');

-- Database menolak referensi silang toko (FK komposit), bahkan untuk service role.
do $$ begin
  insert into public.bookings (branch_id, capster_id, service_id, source, customer_name, scheduled_at, duration_min, price)
  values ('b2000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-000000000001',
          'b2000000-0000-4000-8000-0000000000a1', 'walk_in', 'X', now(), 30, 1);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: booking pakai capster toko lain diterima'; end if;
  raise notice 'ok - FK komposit menolak capster toko lain (%)', sqlerrm;
end $$;
do $$ begin
  insert into public.branch_service_prices (branch_id, service_id, price)
  values ('b2000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000001', 1);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: harga layanan toko lain diterima'; end if;
  raise notice 'ok - FK komposit menolak harga untuk layanan toko lain';
end $$;
do $$ begin
  update public.capsters set branch_id = 'b2000000-0000-4000-8000-000000000001'
  where id = '33333333-3333-4333-8333-000000000002';
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: capster dipindah ke cabang toko lain'; end if;
  raise notice 'ok - capster tidak bisa dipindah ke cabang toko lain';
end $$;

set local role anon;
select pg_temp.ok((select count(*) from public.branch_service_catalog
  where branch_id = 'b2000000-0000-4000-8000-000000000001') = 1,
  'katalog cabang kings hanya berisi layanan kings (layanan global pole tidak bocor)');
select pg_temp.ok((select count(*) from public.get_branch_queue_count('0b000000-0000-4000-8000-000000000002')) = 1,
  'antrian live per toko hanya cabang toko itu');
reset role;

-- Customer pole booking di toko kings: otomatis jadi member kings, poin terpisah.
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000011');
set local role authenticated;
do $$ begin
  perform public.create_booking('b2000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000001',
    null, pg_temp.tomorrow_at('Asia/Jakarta', '10:00'));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%tidak tersedia%' then raise exception 'ASSERT GAGAL: layanan pole di cabang kings (%)', sqlerrm; end if;
  raise notice 'ok - layanan toko lain tidak bisa dibooking di cabang ini';
end $$;
select set_config('test.bk', (public.create_booking('b2000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-0000000000a1', null, pg_temp.tomorrow_at('Asia/Jakarta', '10:00'))) ->> 'id', true);
select pg_temp.ok((select tenant_id = '0b000000-0000-4000-8000-000000000002' and price = 50000 and discount = 0
  from public.bookings where id = current_setting('test.bk')::uuid),
  'limit 3 booking aktif dihitung per toko; tier Gold pole tidak memberi diskon di kings');
select pg_temp.ok((public.get_my_loyalty('0b000000-0000-4000-8000-000000000002') ->> 'points_balance')::int = 0,
  'saldo poin di toko kings terpisah (0)');
select pg_temp.ok((public.get_my_loyalty('0a000000-0000-4000-8000-000000000001') ->> 'points_balance')::int > 0,
  'saldo poin di toko pole tetap');
select pg_temp.ok((select count(*) from public.tenant_members) = 2, 'customer melihat 2 keanggotaan miliknya sendiri');
reset role;

-- Owner pole tidak punya akses apa pun ke toko kings (dan sebaliknya).
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
set local role authenticated;
select pg_temp.ok(not public.is_tenant_admin('0b000000-0000-4000-8000-000000000002'), 'owner pole bukan admin kings');
select pg_temp.ok((select count(*) from public.bookings where tenant_id = '0b000000-0000-4000-8000-000000000002') = 0,
  'owner pole tidak melihat booking kings');
select pg_temp.ok((select count(*) from public.tenant_members where tenant_id = '0b000000-0000-4000-8000-000000000002') = 0,
  'owner pole tidak melihat member kings');
select pg_temp.ok(not exists (select 1 from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000022'),
  'owner pole tidak melihat profil customer yang hanya member kings');
do $$ begin
  perform public.set_capster_status('off', 'b2000000-0000-4000-8000-0000000000c1');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: owner pole ubah capster kings (%)', sqlerrm; end if;
  raise notice 'ok - owner pole tidak bisa ubah status capster kings';
end $$;
do $$ begin
  perform public.cancel_booking(current_setting('test.bk')::uuid);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: owner pole batalkan booking kings (%)', sqlerrm; end if;
  raise notice 'ok - owner pole tidak bisa membatalkan booking kings';
end $$;
do $$ begin
  perform public.add_walk_in('b2000000-0000-4000-8000-0000000000a1', 'Penyusup', null, null,
    'b2000000-0000-4000-8000-000000000001');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%bukan staf%' then raise exception 'ASSERT GAGAL: walk-in di toko lain (%)', sqlerrm; end if;
  raise notice 'ok - owner pole tidak bisa input walk-in di kings';
end $$;
select pg_temp.ok(public.storage_tenant_admin('0a000000-0000-4000-8000-000000000001/capsters/x.jpg'),
  'owner pole boleh upload ke folder toko pole');
select pg_temp.ok(not public.storage_tenant_admin('0b000000-0000-4000-8000-000000000002/capsters/x.jpg'),
  'owner pole tidak boleh upload ke folder toko kings');
select pg_temp.ok(not public.storage_tenant_admin('capsters/x.jpg'), 'path tanpa folder toko ditolak');
reset role;

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000021'); -- owner kings
set local role authenticated;
select pg_temp.ok((select count(*) from public.bookings) = 1, 'owner kings hanya melihat booking kings');
select pg_temp.ok((select count(*) from public.tenant_members) = 3, 'owner kings melihat 3 member kings saja');
select pg_temp.ok((select count(*) from public.point_transactions) = 0, 'owner kings tidak melihat riwayat poin toko pole');
do $$ begin
  perform public.confirm_membership(current_setting('test.m1')::uuid, false);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%Tidak diizinkan%' then raise exception 'ASSERT GAGAL: owner kings konfirmasi membership pole (%)', sqlerrm; end if;
  raise notice 'ok - owner kings tidak bisa memproses membership pole';
end $$;
-- walk-in di kings dengan HP milik customer pole-only -> TIDAK ditautkan
select set_config('test.wk', (public.add_walk_in('b2000000-0000-4000-8000-0000000000a1', 'Tamu', '0813-3333-4444',
  null, 'b2000000-0000-4000-8000-000000000001')) ->> 'id', true);
select pg_temp.ok((select customer_id is null from public.bookings where id = current_setting('test.wk')::uuid),
  'walk-in tidak ditautkan ke customer toko lain lewat nomor HP');
reset role;

-- Capster pole tidak bisa check-in booking kings.
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;
do $$ begin
  perform public.start_booking(current_setting('test.bk')::uuid);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%bukan staf%' then raise exception 'ASSERT GAGAL: capster pole mulai booking kings (%)', sqlerrm; end if;
  raise notice 'ok - capster pole tidak bisa memulai booking kings';
end $$;
reset role;

-- join_tenant: akun lama masuk ke situs toko lain -> jadi customer (bukan admin)
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002'); -- admin cabang pole
set local role authenticated;
select pg_temp.ok((public.join_tenant('0b000000-0000-4000-8000-000000000002') ->> 'role') = 'customer',
  'join_tenant: admin toko A masuk toko B sebagai customer');
select pg_temp.ok((public.join_tenant('0a000000-0000-4000-8000-000000000001') ->> 'role') = 'admin',
  'join_tenant tidak menurunkan role yang sudah ada');
reset role;
update public.tenants set status = 'suspended' where id = '0b000000-0000-4000-8000-000000000002';
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000013');
set local role authenticated;
do $$ begin
  perform public.join_tenant('0b000000-0000-4000-8000-000000000002');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%tidak aktif%' then raise exception 'ASSERT GAGAL: join toko suspended (%)', sqlerrm; end if;
  raise notice 'ok - tidak bisa bergabung ke toko yang di-suspend';
end $$;
reset role;

-- ---------------------------------------------------------------------
-- AKUN CAPSTER DIKELOLA ADMIN & DOMAIN SENDIRI
-- ---------------------------------------------------------------------
select pg_temp.ok((select count(*) from public.tenant_members where account_managed) = 0,
  'account_managed default false');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000011');
set local role authenticated;
do $$ begin
  update public.tenant_members set account_managed = true where profile_id = auth.uid();
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: customer bisa ubah account_managed'; end if;
  raise notice 'ok - customer tidak bisa menandai akunnya sendiri sebagai dikelola admin';
end $$;
do $$ begin
  update public.tenants set custom_domain = 'curang.com' where slug = 'pole';
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: user bisa ubah domain toko'; end if;
  raise notice 'ok - domain toko hanya bisa diubah server (service role)';
end $$;
reset role;
update public.tenants set custom_domain = 'kingsbarber.com' where slug = 'kings';
select pg_temp.ok((select slug from public.tenants where custom_domain = 'kingsbarber.com') = 'kings',
  'domain sendiri tersimpan & bisa dicari');
do $$ begin
  update public.tenants set custom_domain = 'kingsbarber.com' where slug = 'pole';
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: satu domain dipakai dua toko'; end if;
  raise notice 'ok - satu domain tidak bisa dipakai dua toko';
end $$;
do $$ begin
  update public.tenants set custom_domain = 'www.KINGS.com' where slug = 'pole';
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: domain tidak dinormalisasi diterima'; end if;
  raise notice 'ok - domain wajib huruf kecil tanpa www.';
end $$;

-- ---------------------------------------------------------------------
-- STAMP (toko kings: stamp ON, poin OFF -> default toko baru)
-- ---------------------------------------------------------------------
update public.tenants set status = 'active', stamp_goal = 3, stamp_reward_label = 'Gratis Royal Cut'
where slug = 'kings';
select pg_temp.ok((select loyalty_stamps_enabled and not loyalty_points_enabled from public.tenants where slug = 'kings'),
  'toko baru: stamp aktif, poin & tier mati (default)');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000021'); -- owner kings
set local role authenticated;
do $$
declare r jsonb; i int;
begin
  for i in 1..3 loop
    r := public.add_walk_in('b2000000-0000-4000-8000-0000000000a1', '', '0812-1111-2222',
      'b2000000-0000-4000-8000-0000000000c1');
    r := public.finish_booking((r ->> 'id')::uuid);
    perform set_config('test.fin' || i, r::text, true);
  end loop;
end $$;
reset role;
select pg_temp.ok((current_setting('test.fin1')::jsonb -> 'stamp' ->> 'count')::int = 1
  and (current_setting('test.fin1')::jsonb ->> 'points_awarded')::int = 0,
  'selesai potong: +1 stamp (1/3), poin tidak diberikan karena poin mati');
select pg_temp.ok((current_setting('test.fin3')::jsonb -> 'stamp' ->> 'voucher')::boolean
  and (current_setting('test.fin3')::jsonb -> 'stamp' ->> 'count')::int = 0,
  'stamp ke-3 = kartu penuh -> voucher terbit, kartu kembali 0');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000022'); -- pelanggan kings
set local role authenticated;
select pg_temp.ok((public.get_my_stamps('0b000000-0000-4000-8000-000000000002') -> 'vouchers' -> 0 ->> 'label')
  = 'Gratis Royal Cut', 'pelanggan melihat voucher di akunnya');
select pg_temp.ok(coalesce(public.get_my_loyalty('0b000000-0000-4000-8000-000000000002') -> 'tier', 'null'::jsonb)
  = 'null'::jsonb, 'tidak ada tier/diskon saat poin mati');
select set_config('test.bv', (public.create_booking('b2000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-0000000000a1', null, pg_temp.tomorrow_at('Asia/Jakarta', '12:00'))) ->> 'id', true);
select pg_temp.ok((public.redeem_voucher(current_setting('test.bv')::uuid) ->> 'total')::int = 0,
  'voucher 100% dipakai saat booking -> total Rp0');
do $$ begin
  perform public.redeem_voucher(current_setting('test.bv')::uuid);
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm not like '%sudah memakai voucher%' then raise exception 'ASSERT GAGAL: voucher ganda (%)', sqlerrm; end if;
  raise notice 'ok - satu booking hanya satu voucher';
end $$;
select public.cancel_booking(current_setting('test.bv')::uuid);
select pg_temp.ok(jsonb_array_length(public.get_my_stamps('0b000000-0000-4000-8000-000000000002') -> 'vouchers') = 1,
  'booking dibatalkan -> voucher kembali tersedia');
do $$ begin
  perform public.request_membership((select id from public.membership_tiers limit 1),
    'b2000000-0000-4000-8000-000000000001');
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: membership di toko tanpa poin'; end if;
  raise notice 'ok - membership berbayar ditolak di toko yang tidak memakai poin & tier';
end $$;
reset role;

-- orang lain tidak bisa memakai voucher pelanggan ini
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000011');
set local role authenticated;
do $$ begin
  perform public.redeem_voucher(current_setting('test.bk')::uuid,
    (select id from public.stamp_vouchers limit 1));
  raise exception 'NO_ERROR';
exception when others then
  if sqlerrm = 'NO_ERROR' then raise exception 'ASSERT GAGAL: voucher orang lain dipakai'; end if;
  raise notice 'ok - voucher hanya bisa dipakai pemiliknya (%)', sqlerrm;
end $$;
select pg_temp.ok((select count(*) from public.stamp_vouchers) = 0, 'pelanggan lain tidak melihat voucher orang lain');
reset role;

-- walk-in: staf menukarkan voucher pelanggan, potong gratis tidak menambah stamp
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000021');
set local role authenticated;
select set_config('test.wv', (public.add_walk_in('b2000000-0000-4000-8000-0000000000a1', '', '081211112222',
  'b2000000-0000-4000-8000-0000000000c1')) ->> 'id', true);
select pg_temp.ok((public.redeem_voucher(current_setting('test.wv')::uuid) ->> 'total')::int = 0,
  'walk-in: staf menukarkan voucher pelanggan (tanpa pilih id)');
select pg_temp.ok((public.finish_booking(current_setting('test.wv')::uuid) -> 'stamp') = 'null'::jsonb,
  'potong gratis pakai voucher tidak menambah stamp');
reset role;

-- ---------------------------------------------------------------------
-- LANGGANAN: daftar mandiri, trial, batas paket, tagihan
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000031', 'authenticated', 'authenticated',
        'Baru@Test.Local', '{"full_name":"Owner Baru"}', now(), now());
select set_config('test.nt', public.create_tenant_signup('aaaaaaaa-0000-4000-8000-000000000031', 'tokobaru',
  'Toko Baru Barber', 'Cabang Utama', 'Depok', 'Jl. Margonda 1', '0812-0000-3131')::text, true);
select pg_temp.ok((select status = 'trial' and plan = 'pro' and trial_ends_at > now() + interval '13 days'
                    and not loyalty_points_enabled and loyalty_stamps_enabled
                   from public.tenants where id = current_setting('test.nt')::uuid),
  'daftar mandiri: status trial 14 hari, fitur Pro, stamp aktif, poin mati');
select pg_temp.ok((select role = 'admin' and branch_id is null from public.tenant_members
                   where tenant_id = current_setting('test.nt')::uuid and profile_id = 'aaaaaaaa-0000-4000-8000-000000000031'),
  'pendaftar jadi owner toko barunya');
select pg_temp.ok((select count(*) from public.branch_service_catalog where tenant_id = current_setting('test.nt')::uuid) = 4,
  'toko baru langsung punya 1 cabang + 4 layanan siap booking');
do $$ begin
  perform public.create_tenant_signup('aaaaaaaa-0000-4000-8000-000000000031', 'tokobaru2', 'Lagi', '', 'X', 'Y', '1');
  raise exception 'harusnya gagal';
exception when others then
  if sqlerrm <> 'TRIAL_USED' then raise; end if;
end $$;
select pg_temp.ok(true, 'satu email hanya sekali free trial');
do $$ begin
  perform public.create_tenant_signup('aaaaaaaa-0000-4000-8000-000000000001', 'pole', 'Duplikat', '', 'X', 'Y', '1');
  raise exception 'harusnya gagal';
exception when others then
  if sqlerrm <> 'SLUG_TAKEN' then raise; end if;
end $$;
select pg_temp.ok(true, 'subdomain yang sudah dipakai ditolak');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000031');
set local role authenticated;
do $$ begin
  perform public.create_tenant_signup('aaaaaaaa-0000-4000-8000-000000000031', 'curang', 'X', '', 'X', 'Y', '1');
  raise exception 'harusnya gagal';
exception when insufficient_privilege then null;
end $$;
select pg_temp.ok(true, 'create_tenant_signup tidak bisa dipanggil langsung dari browser');
reset role;

-- batas paket: trial = Pro (3 cabang)
insert into public.branches (tenant_id, slug, name) values
  (current_setting('test.nt')::uuid, 'dua', 'Dua'), (current_setting('test.nt')::uuid, 'tiga', 'Tiga');
do $$ begin
  insert into public.branches (tenant_id, slug, name) values (current_setting('test.nt')::uuid, 'empat', 'Empat');
  raise exception 'harusnya gagal';
exception when others then
  if sqlerrm not like 'Paket Pro maksimal 3 cabang%' then raise; end if;
end $$;
select pg_temp.ok(true, 'trial/Pro: cabang ke-4 ditolak');

-- tagihan Basic 1 bulan -> konfirmasi -> aktif, fitur Pro dimatikan
update public.tenants set loyalty_points_enabled = true where id = current_setting('test.nt')::uuid;
update public.branches set home_service_enabled = true where tenant_id = current_setting('test.nt')::uuid and slug = 'utama';
insert into public.subscription_invoices (number, tenant_id, plan, months, amount, unique_code, total)
values ('INV-T1', current_setting('test.nt')::uuid, 'basic', 1, 99000, 123, 99123);
do $$ begin
  insert into public.subscription_invoices (number, tenant_id, plan, months, amount, unique_code, total)
  values ('INV-T2', current_setting('test.nt')::uuid, 'pro', 1, 249000, 1, 249001);
  raise exception 'harusnya gagal';
exception when unique_violation then null;
end $$;
select pg_temp.ok(true, 'hanya satu tagihan menunggu per toko');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000031');
set local role authenticated;
select pg_temp.ok((select count(*) from public.subscription_invoices) = 1, 'owner melihat tagihan tokonya');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000022');
set local role authenticated;
select pg_temp.ok((select count(*) from public.subscription_invoices) = 0, 'pelanggan/toko lain tidak melihat tagihan');
reset role;

select set_config('test.conf', public.confirm_subscription_invoice(
  (select id from public.subscription_invoices where number = 'INV-T1'), 'aaaaaaaa-0000-4000-8000-000000000001')::text, true);
select pg_temp.ok((select status = 'active' and plan = 'basic' and not loyalty_points_enabled
                     and paid_until between now() + interval '27 days' and now() + interval '32 days'
                   from public.tenants where id = current_setting('test.nt')::uuid),
  'konfirmasi bayar: aktif paket Basic 1 bulan, poin dimatikan');
select pg_temp.ok(not exists (select 1 from public.branches where tenant_id = current_setting('test.nt')::uuid and home_service_enabled),
  'turun ke Basic: home service dimatikan');
do $$ begin
  update public.tenants set loyalty_points_enabled = true where id = current_setting('test.nt')::uuid;
  raise exception 'harusnya gagal';
exception when others then
  if sqlerrm not like 'Poin & membership tersedia mulai paket Pro%' then raise; end if;
end $$;
select pg_temp.ok(true, 'Basic: poin & membership tidak bisa dinyalakan');
do $$ begin
  perform public.confirm_subscription_invoice((select id from public.subscription_invoices where number = 'INV-T1'), null);
  raise exception 'harusnya gagal';
exception when others then
  if sqlerrm not like 'Tagihan ini sudah dibayar%' then raise; end if;
end $$;
select pg_temp.ok(true, 'tagihan yang sudah dibayar tidak bisa dikonfirmasi dua kali');

-- perpanjangan berlanjut dari paid_until
insert into public.subscription_invoices (number, tenant_id, plan, months, amount, unique_code, total)
values ('INV-T3', current_setting('test.nt')::uuid, 'pro', 3, 747000, 5, 747005);
select public.confirm_subscription_invoice((select id from public.subscription_invoices where number = 'INV-T3'), null);
select pg_temp.ok((select plan = 'pro' and paid_until > now() + interval '115 days' from public.tenants
                   where id = current_setting('test.nt')::uuid),
  'perpanjang 3 bulan Pro: dihitung dari akhir masa aktif sebelumnya');

-- Basic: capster aktif maksimal 3
update public.tenants set plan = 'basic' where id = current_setting('test.nt')::uuid;
insert into public.capsters (branch_id, slug, name)
select id, 'c' || g, 'Capster ' || g from public.branches, generate_series(1, 3) g
where tenant_id = current_setting('test.nt')::uuid and slug = 'utama';
do $$ begin
  insert into public.capsters (branch_id, slug, name)
  select id, 'c4', 'Capster 4' from public.branches where tenant_id = current_setting('test.nt')::uuid and slug = 'utama';
  raise exception 'harusnya gagal';
exception when others then
  if sqlerrm not like 'Paket Basic maksimal 3 capster%' then raise; end if;
end $$;
select pg_temp.ok(true, 'Basic: capster aktif ke-4 ditolak');

-- ---------------------------------------------------------------------
-- TAMPILAN WEBSITE: draft rahasia, published publik
-- ---------------------------------------------------------------------
insert into public.site_settings (tenant_id, draft, published)
values ('0a000000-0000-4000-8000-000000000001', '{"template":"klasik","hero":{"title":"RAHASIA"}}', '{"template":"neon"}');
set local role anon;
select pg_temp.ok((select published ->> 'template' from public.site_settings
                   where tenant_id = '0a000000-0000-4000-8000-000000000001') = 'neon',
  'pengunjung membaca tampilan yang sudah terbit');
do $$ begin
  perform draft from public.site_settings;
  raise exception 'harusnya gagal';
exception when insufficient_privilege then null;
end $$;
select pg_temp.ok(true, 'draft tampilan tidak bisa dibaca pengunjung');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
set local role authenticated;
do $$ begin
  update public.site_settings set published = '{"template":"minimal"}';
  raise exception 'harusnya gagal';
exception when insufficient_privilege then null;
end $$;
select pg_temp.ok(true, 'tampilan hanya bisa diubah lewat server (service role)');
reset role;

\echo '=== SEMUA TES LULUS (rollback) ==='
rollback;
