# Barbershop SaaS — multi-toko, multi-cabang

Next.js 16 (App Router, `proxy.ts`, Cache Components) + Supabase (Postgres, Auth, Realtime, RLS, Storage) + Vercel.
Tema hitam `#050505`, merah `#ff1f3d`, biru elektrik `#2563ff` ala barber pole; Bebas Neue / Work Sans / JetBrains Mono.

> **Multi-toko (multi-tenant)**: setiap client = 1 toko dengan subdomain sendiri (`kings.domainkamu.com`),
> admin, cabang, capster, customer, dan landing page sendiri. Nama & tagline toko ada di tabel `tenants`;
> nama platform (domain utama) diatur lewat `NEXT_PUBLIC_PLATFORM_NAME`.

## Multi-toko: cara kerja

- **Routing** (`proxy.ts` → `lib/supabase/proxy.ts`, `lib/tenant-host.ts`):
  - `domainkamu.com` / `www` → situs platform (`app/platform/*`).
  - `slug.domainkamu.com` → toko `slug`. Proxy mengisi header `x-pb-tenant-id/slug`; header kiriman browser dibuang.
  - Host lain (`*.vercel.app`, `localhost`) → mode pratinjau: `?toko=slug` (disimpan di cookie) atau `DEFAULT_TENANT_SLUG`.
  - Slug tak dikenal → "Barbershop belum terdaftar"; toko `suspended` → halaman nonaktif (owner tetap bisa ke `/admin`).
- **Data**: semua tabel inti punya `tenant_id` + FOREIGN KEY komposit `(tenant_id, id)` → database menolak data yang
  menyilang toko (booking toko A dengan capster toko B, dsb.), bahkan lewat service role.
- **Akun**: satu akun Supabase untuk semua toko. Role, cabang, poin, dan kode referral **per toko** di
  `tenant_members`. Login/daftar di situs toko otomatis menjadikan akun itu customer toko tsb (`join_tenant`).
  Admin toko A hanyalah customer di toko B.
- **Server**: `getCurrentTenant()` / `currentTenantId()` (`lib/tenant.ts`) membaca header dari proxy; semua query
  publik dan semua query service role di admin **wajib** difilter `tenant_id`.
- **Storage**: file upload disimpan di `media/<tenant_id>/...`; policy hanya mengizinkan admin toko pemilik folder.
- **Domain sendiri** (`/admin/domain`, owner toko): domain client ditambahkan ke project Vercel yang sama lewat
  REST API (`lib/vercel-domains.ts`), halaman menampilkan record DNS yang harus dipasang, tombol "Cek ulang"
  menandai `tenants.custom_domain_verified_at`. Proxy mengenali toko dari `tenants.custom_domain`. Email konfirmasi
  daftar dari domain sendiri dikirim lewat subdomain toko (lolos allow-list Supabase) lalu kembali ke domain toko.
  Butuh env `PLATFORM_VERCEL_TOKEN`, `PLATFORM_VERCEL_PROJECT_ID`, `PLATFORM_VERCEL_TEAM_ID`.
- **Akun capster dari admin** (`/admin/capsters`): admin membuat akun login (email + password sementara, tampil
  sekali), akun langsung ber-role capster. Reset password hanya untuk akun yang dibuat admin toko itu
  (`tenant_members.account_managed`); semua user bisa ganti password di `/account#password`.

---

## Langganan & panel platform

- **Daftar mandiri** di `domainutama/daftar`: owner mengisi nama toko, alamat website (subdomain), cabang pertama,
  dan akun. Toko langsung jadi (1 cabang + 4 layanan contoh) dengan **trial 14 hari fitur Pro**, owner langsung
  masuk ke `/admin` tokonya. Satu email hanya sekali trial.
- **Paket** (`lib/plans.ts` = `public.plan_limits()`):

  | Paket  | Harga/bulan | Cabang | Capster aktif | Poin & membership, home service, domain sendiri |
  | ------ | ----------- | ------ | ------------- | ----------------------------------------------- |
  | Basic  | Rp99.000    | 1      | 3             | –                                               |
  | Pro    | Rp249.000   | 3      | 15            | ✓                                               |
  | Bisnis | Rp499.000   | ∞      | ∞             | ✓                                               |

  12 bulan = bayar 10. Batas & fitur dijaga trigger database, bukan hanya UI.

- **Bayar**: owner membuat tagihan di Admin → Langganan (nominal + kode unik 3 digit), transfer, lalu klik
  "Saya sudah transfer". Super admin mengonfirmasi di `domainutama/admin` → paket aktif, masa aktif bertambah
  (berlanjut dari sisa masa aktif).
- **Habis**: banner pengingat di admin; 3 hari masa tenggang, lalu website pelanggan ditutup (data aman, owner
  tetap bisa masuk admin untuk membayar).
- **Panel platform** (`domainutama/admin`, login di `domainutama/masuk`): semua toko + pemilik, tagihan menunggu,
  perpanjang trial, ubah paket, nonaktifkan toko, atur rekening & WhatsApp tujuan transfer. Akses:
  `profiles.is_platform_admin = true` atau email di `PLATFORM_ADMIN_EMAILS`.

## Tampilan website (Admin → Tampilan website)

Owner toko mengatur landing page tanpa coding; disimpan di `public.site_settings` (draft & published, divalidasi
`lib/site.ts`):

- **Template**: Neon (bawaan), Klasik (espresso + krem + kuningan, huruf serif), Minimal (terang). Warna utama &
  kedua bisa diganti; semua komponen mengikuti lewat variabel CSS.
- **Identitas**: logo, Instagram/TikTok/Facebook/WhatsApp, tombol WhatsApp melayang, sembunyikan tulisan
  "Dibuat dengan …" (Pro ke atas).
- **Hero**: judul (`*kata*` warna utama, `_kata_` warna kedua), kalimat, tombol, foto latar.
- **Susunan**: tampilkan/sembunyikan, urutkan, dan ganti judul setiap section — termasuk section baru Tentang kami,
  Galeri, Testimoni, FAQ, Lokasi + peta. Menu header mengikuti.
- **SEO**: judul, deskripsi, gambar saat link dibagikan.
- **Simpan draf → Pratinjau → Terbitkan**: pratinjau hanya terlihat oleh owner (cookie + cek role di server).


| #    | Fitur                                                                                                                                                                   | Lokasi                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Inti | Auth customer / capster / admin + redirect per role setelah login                                                                                                       | `/login`, `/register`, `app/actions/auth.ts`                  |
| Inti | Booking: cabang → layanan → capster → jam → konfirmasi, `booking_code` unik + QR token                                                                                  | `components/booking/booking-wizard.tsx`, RPC `create_booking` |
| Inti | Admin: cabang, layanan, capster, booking (check-in, mulai, selesai, batal, no-show)                                                                                     | `/admin/*`                                                    |
| Inti | Status board capster real-time (kosong/sibuk/istirahat/off) di landing                                                                                                  | `components/landing/live-status-board.tsx`                    |
| 1    | Lookbook berkategori, filter pill                                                                                                                                       | `/lookbook?cat=fade`                                          |
| 2    | Profil capster publik (bio, spesialisasi, foto, karya, status live)                                                                                                     | `/capsters/[slug]`                                            |
| 3    | Harga per-cabang (override harga dasar, termasuk harga home service)                                                                                                    | `/admin/services`, view `branch_service_catalog`              |
| 4    | Membership + poin + referral (tier Bronze→Platinum, bayar manual, konfirmasi admin)                                                                                     | `/membership`, `/account`, `/admin/memberships`               |
| 5    | Home service: request, admin konfirmasi + assign capster + harga final, capster OTW/selesai                                                                             | `/home-service`, `/admin/home-service`                        |
| 6    | Booking langsung di landing (form menempel di bawah cabang yang dipilih) + login yang ingat pilihan                                                                     | `/#booking`                                                   |
| 7    | Slot tersedia/penuh per 30 menit via RPC `get_branch_day_bookings` (SECURITY DEFINER, data minimal)                                                                     | `lib/slots.ts`                                                |
| 8    | Konsol capster: toggle status, antrian online + walk-in real-time, stopwatch **Mulai/Selesai** + poin loyalty, badge antrian live di landing (`get_branch_queue_count`) | `/capster`                                                    |
| +    | Check-in QR (scan pakai kamera HP / `BarcodeDetector`, atau ketik kode)                                                                                                 | `/checkin`                                                    |

Ditunda sesuai rencana: **Midtrans** (membership masih manual-confirm) dan **Wedding Package**.

---

## 1. Siapkan database Supabase (`rnhlfszcmfqakeohfrnm`)

Jalankan **semua** file di `supabase/migrations/` berurutan (init lalu `multi_tenant`). Migrasi multi-toko
aman dijalankan di atas data lama: data yang sudah ada dipindahkan ke toko pertama `pole`.

**Opsi A — SQL Editor (paling cepat)**

1. Supabase Dashboard → SQL Editor → jalankan `20261130120000_barbershop_init.sql`, lalu `20261201090000_multi_tenant.sql`.
2. (Opsional, data demo) tempel `supabase/seed.sql` → Run. Isinya toko `pole` dengan 3 cabang (Kemang WIB, Dago WIB, Seminyak WITA), 9 layanan, 9 capster, 4 tier, 12 item lookbook.

**Opsi B — Supabase CLI**

```bash
supabase init            # sekali, membuat supabase/config.toml (folder migrations tetap dipakai)
supabase link --project-ref rnhlfszcmfqakeohfrnm
supabase db push         # menjalankan supabase/migrations
psql "<connection string>" -f supabase/seed.sql   # opsional
```

**Auth settings** (Dashboard → Authentication):

- _URL Configuration_: Site URL = domain utama; tambahkan `https://*.<domain>/auth/confirm` (wildcard, untuk
  semua subdomain toko), `https://<domain>/**`, dan `http://*.localhost:3000/**` ke Redirect URLs.
- _Email Templates → Confirm signup_ (disarankan, agar link konfirmasi bisa dibuka di device lain):
  ```html
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Konfirmasi email</a>
  ```
  Template bawaan (`{{ .ConfirmationURL }}`) juga didukung (alur `?code=`), tapi hanya di browser yang sama.

**Bootstrap owner toko**: daftar lewat `/register` di situs toko, lalu di SQL Editor:

```sql
update public.tenant_members m set role = 'admin', branch_id = null
from public.profiles p, public.tenants t
where p.id = m.profile_id and t.id = m.tenant_id and p.email = 'emailkamu@domain.com' and t.slug = 'pole';
-- branch_id null = owner (semua cabang toko). Isi branch_id untuk admin cabang.
```

Toko baru (sebelum pendaftaran mandiri dibuka):
`insert into public.tenants (slug, name, short_name, status) values ('kings', 'Kings Barber', 'KINGS', 'active');`

Akun capster: capster daftar biasa → admin buka **Admin → Capster → Tautkan akun** (role otomatis jadi `capster`).

---

## 2. Environment variables

Salin `.env.example` → `.env.local` (lokal) dan isi juga di **Vercel → Settings → Environment Variables**:

| Variabel                               | Isi                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://rnhlfszcmfqakeohfrnm.supabase.co`                                      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key (`sb_publishable_…`) — atau `NEXT_PUBLIC_SUPABASE_ANON_KEY`     |
| `SUPABASE_SECRET_KEY`                  | secret key (`sb_secret_…`) — atau `SUPABASE_SERVICE_ROLE_KEY`. **Server only.** |
| `NEXT_PUBLIC_SITE_URL`                 | opsional, fallback origin                                                       |
| `NEXT_PUBLIC_ROOT_DOMAIN`              | domain utama platform, mis. `potongin.id` (subdomain = toko)                    |
| `DEFAULT_TENANT_SLUG`                  | toko untuk host pratinjau (`*.vercel.app`, `localhost`), mis. `pole`            |
| `NEXT_PUBLIC_PLATFORM_NAME`            | opsional, nama platform di domain utama                                         |
| `PLATFORM_VERCEL_TOKEN`                | token Vercel untuk fitur domain sendiri. **Server only.**                       |
| `PLATFORM_VERCEL_PROJECT_ID`           | id project Vercel (`prj_…`)                                                     |
| `PLATFORM_VERCEL_TEAM_ID`              | id team Vercel (`team_…`)                                                       |

**Domain**: tambahkan `domainkamu.com` dan `*.domainkamu.com` ke project Vercel. Wildcard butuh nameserver domain
diarahkan ke Vercel (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`).

## 3. Deploy ke Vercel

```bash
npm install
npm run build      # sama dengan yang dijalankan Vercel
```

Import repo di Vercel (framework Next.js terdeteksi otomatis, Node ≥ 20.9), isi env di atas, deploy.
Font di-host sendiri (`app/fonts`) sehingga build tidak bergantung Google Fonts.

## 4. Jalankan lokal

```bash
npm install
cp .env.example .env.local   # isi key
npm run dev                  # http://pole.localhost:3000 (toko), http://localhost:3000 (platform / DEFAULT_TENANT_SLUG)
```

---

## Arsitektur & keputusan penting

- **Next.js 16**: `proxy.ts` (bukan middleware) hanya me-refresh sesi Supabase + cek login optimistis untuk
  `/account`, `/admin`, `/capster`, `/checkin`, `/booking/[code]`. Otorisasi role dilakukan di server (`lib/auth.ts`).
  `params`/`searchParams` selalu `Promise`. **Cache Components + Partial Prefetching aktif** (default 16.4):
  semua akses data dinamis dibungkus `<Suspense>`, dan `createClient()` memanggil `io()` supaya klien Supabase
  (yang membaca jam untuk cek token) tidak ikut prerender/runtime-prefetch.
- **Mutasi bisnis = RPC Postgres** (`create_booking`, `checkin_booking`, `start_booking`, `finish_booking`,
  `add_walk_in`, `set_capster_status`, `request_home_service`, `update_home_service`, `request_membership`,
  `confirm_membership`, …). Harga, diskon tier, slot, antrian, dan poin dihitung di DB, bukan dipercaya dari client.
- **Anti double-booking** di level DB: exclusion constraint `bookings_no_overlap` (btree_gist) per capster.
- **RLS**: katalog publik bisa dibaca anon; booking hanya pemilik + staf cabang; tulis langsung dari client dikunci
  (kecuali kolom aman di `profiles`). Halaman admin membaca/menulis CRUD lewat `createAdminClient()` **setelah**
  `requireAdmin()`, dengan cakupan cabang (super admin vs admin cabang).
- **Multi-cabang & zona waktu**: semua tabel inti punya `branch_id`; tiap cabang punya `timezone`
  (WIB/WITA/WIT) dan seluruh perhitungan jam/slot/antrian harian memakai zona cabang.
- **Realtime**: publication `supabase_realtime` berisi `capsters`, `bookings`, `branch_queue_live`,
  `home_service_requests`, `memberships`. Badge antrian publik membaca tabel ringkas `branch_queue_live`
  (dijaga trigger) sehingga anon tidak pernah melihat data booking. Semua layar live punya polling cadangan.

### Aturan bisnis

- Poin: **1 poin / Rp1.000** yang dibayar × pengali tier, masuk saat capster/admin menekan **Selesai**
  (walk-in ikut dapat poin bila nomor HP cocok dengan akun terdaftar).
- Referral: teman daftar pakai kode → saat potong pertama selesai, pemilik kode **+100**, teman **+50** (sekali).
- Tier naik otomatis dari poin seumur hidup (Bronze 0, Silver 500, Gold 1.500, Platinum 4.000) atau via
  membership berbayar yang dikonfirmasi admin; diskon tier otomatis saat booking.
- Customer maks. 3 booking aktif, 2 request home service berjalan, 1 permintaan membership pending.
- Slot: grid `slot_minutes` cabang (default 30) dari jam buka; layanan harus selesai sebelum jam tutup.
- Satu capster hanya bisa menjalankan satu stopwatch; **Mulai** → status Sibuk, **Selesai** → kembali Kosong.

### Bug lama yang sudah ditangani dari awal

| Masalah                                                    | Penanganan                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `fill_input()` tidak bisa isi `datetime-local`             | Tidak ada `datetime-local`: tanggal (`type=date`) + pilihan jam / grid slot          |
| RLS memblokir admin membaca semua baris                    | Policy admin lengkap **dan** `createAdminClient()` di halaman admin                  |
| Anon tidak bisa cek slot kosong                            | RPC `get_branch_day_bookings` SECURITY DEFINER, hanya `capster_id/starts_at/ends_at` |
| Infinite recursion `current_role_is()` ↔ policy `profiles` | Semua helper RLS SECURITY DEFINER + `search_path=''`                                 |
| Kontras pastel tak terbaca di latar hitam                  | Pola badge `bg-X/15 text-X-400 border-X/40` + glow (`lib/constants.ts`)              |

---

## Testing

```bash
npm run typecheck && npm run lint && npm test   # TypeScript, ESLint, unit test (slot, zona waktu, format)
DATABASE_URL=postgres://... npm run db:test     # 122 assertion RPC + RLS + isolasi antar toko (di-ROLLBACK)
```

`supabase/tests/rpc_rls_test.sql` memakai akun uji di `auth.users` lalu rollback — jalankan di DB lokal/staging,
bukan production.

## Struktur

```
app/(site)        landing, booking, lookbook, capsters, membership, home-service, account, checkin
app/(auth)        login, register        app/auth/confirm   konfirmasi email
app/capster       konsol capster         app/admin          dashboard admin
app/actions       server actions         components/        UI (booking, capster, admin, landing, ui)
app/platform      situs domain utama (platform), halaman toko tidak ditemukan / nonaktif
lib/              supabase clients, auth, slot, zona waktu, tipe
supabase/         migrations, seed, tests
proxy.ts          refresh sesi + proteksi rute
```
