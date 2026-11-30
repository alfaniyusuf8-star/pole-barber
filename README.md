# POLE BARBER CO. — SaaS barbershop multi-cabang

Next.js 16 (App Router, `proxy.ts`, Cache Components) + Supabase (Postgres, Auth, Realtime, RLS, Storage) + Vercel.
Tema hitam `#050505`, merah `#ff1f3d`, biru elektrik `#2563ff` ala barber pole; Bebas Neue / Work Sans / JetBrains Mono.

> Nama brand ada di `lib/constants.ts` (`BRAND`) — ganti di satu tempat itu.

---

## Fitur

| # | Fitur | Lokasi |
|---|---|---|
| Inti | Auth customer / capster / admin + redirect per role setelah login | `/login`, `/register`, `app/actions/auth.ts` |
| Inti | Booking: cabang → layanan → capster → jam → konfirmasi, `booking_code` unik + QR token | `components/booking/booking-wizard.tsx`, RPC `create_booking` |
| Inti | Admin: cabang, layanan, capster, booking (check-in, mulai, selesai, batal, no-show) | `/admin/*` |
| Inti | Status board capster real-time (kosong/sibuk/istirahat/off) di landing | `components/landing/live-status-board.tsx` |
| 1 | Lookbook berkategori, filter pill | `/lookbook?cat=fade` |
| 2 | Profil capster publik (bio, spesialisasi, foto, karya, status live) | `/capsters/[slug]` |
| 3 | Harga per-cabang (override harga dasar, termasuk harga home service) | `/admin/services`, view `branch_service_catalog` |
| 4 | Membership + poin + referral (tier Bronze→Platinum, bayar manual, konfirmasi admin) | `/membership`, `/account`, `/admin/memberships` |
| 5 | Home service: request, admin konfirmasi + assign capster + harga final, capster OTW/selesai | `/home-service`, `/admin/home-service` |
| 6 | Booking langsung di landing (form menempel di bawah cabang yang dipilih) + login yang ingat pilihan | `/#booking` |
| 7 | Slot tersedia/penuh per 30 menit via RPC `get_branch_day_bookings` (SECURITY DEFINER, data minimal) | `lib/slots.ts` |
| 8 | Konsol capster: toggle status, antrian online + walk-in real-time, stopwatch **Mulai/Selesai** + poin loyalty, badge antrian live di landing (`get_branch_queue_count`) | `/capster` |
| + | Check-in QR (scan pakai kamera HP / `BarcodeDetector`, atau ketik kode) | `/checkin` |

Ditunda sesuai rencana: **Midtrans** (membership masih manual-confirm) dan **Wedding Package**.

---

## 1. Siapkan database Supabase (`rnhlfszcmfqakeohfrnm`)

> ⚠️ Migrasi ini untuk **database baru/kosong**. Kalau project sudah berisi tabel dari versi lama
> (`bookings`, `profiles`, `current_role_is`, dst.), backup dulu lalu pakai project/branch baru,
> atau hapus objek lama — jangan dijalankan di atas skema lama.

**Opsi A — SQL Editor (paling cepat)**
1. Supabase Dashboard → SQL Editor → tempel isi `supabase/migrations/20261130120000_barbershop_init.sql` → Run.
2. (Opsional, data demo) tempel `supabase/seed.sql` → Run. Isinya 3 cabang (Kemang WIB, Dago WIB, Seminyak WITA), 9 layanan, 9 capster, 4 tier, 12 item lookbook.

**Opsi B — Supabase CLI**
```bash
supabase init            # sekali, membuat supabase/config.toml (folder migrations tetap dipakai)
supabase link --project-ref rnhlfszcmfqakeohfrnm
supabase db push         # menjalankan supabase/migrations
psql "<connection string>" -f supabase/seed.sql   # opsional
```

**Auth settings** (Dashboard → Authentication):
- *URL Configuration*: Site URL = domain Vercel kamu; tambahkan `https://<domain>/auth/confirm` dan
  `http://localhost:3000/auth/confirm` ke Redirect URLs.
- *Email Templates → Confirm signup* (disarankan, agar link konfirmasi bisa dibuka di device lain):
  ```html
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Konfirmasi email</a>
  ```
  Template bawaan (`{{ .ConfirmationURL }}`) juga didukung (alur `?code=`), tapi hanya di browser yang sama.

**Bootstrap admin pertama**: daftar lewat `/register`, lalu di SQL Editor:
```sql
update public.profiles set role = 'admin', branch_id = null where email = 'emailkamu@domain.com';
-- branch_id null = super admin (semua cabang). Isi branch_id untuk admin cabang.
```
Akun capster: capster daftar biasa → admin buka **Admin → Capster → Tautkan akun** (role otomatis jadi `capster`).

---

## 2. Environment variables

Salin `.env.example` → `.env.local` (lokal) dan isi juga di **Vercel → Settings → Environment Variables**:

| Variabel | Isi |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://rnhlfszcmfqakeohfrnm.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key (`sb_publishable_…`) — atau `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `SUPABASE_SECRET_KEY` | secret key (`sb_secret_…`) — atau `SUPABASE_SERVICE_ROLE_KEY`. **Server only.** |
| `NEXT_PUBLIC_SITE_URL` | opsional, fallback origin |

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
npm run dev                  # http://localhost:3000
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
| Masalah | Penanganan |
|---|---|
| `fill_input()` tidak bisa isi `datetime-local` | Tidak ada `datetime-local`: tanggal (`type=date`) + pilihan jam / grid slot |
| RLS memblokir admin membaca semua baris | Policy admin lengkap **dan** `createAdminClient()` di halaman admin |
| Anon tidak bisa cek slot kosong | RPC `get_branch_day_bookings` SECURITY DEFINER, hanya `capster_id/starts_at/ends_at` |
| Infinite recursion `current_role_is()` ↔ policy `profiles` | Semua helper RLS SECURITY DEFINER + `search_path=''` |
| Kontras pastel tak terbaca di latar hitam | Pola badge `bg-X/15 text-X-400 border-X/40` + glow (`lib/constants.ts`) |

---

## Testing

```bash
npm run typecheck && npm run lint && npm test   # TypeScript, ESLint, unit test (slot, zona waktu, format)
DATABASE_URL=postgres://... npm run db:test     # 80+ assertion RPC + RLS (dalam transaksi, di-ROLLBACK)
```
`supabase/tests/rpc_rls_test.sql` memakai akun uji di `auth.users` lalu rollback — jalankan di DB lokal/staging,
bukan production.

## Struktur
```
app/(site)        landing, booking, lookbook, capsters, membership, home-service, account, checkin
app/(auth)        login, register        app/auth/confirm   konfirmasi email
app/capster       konsol capster         app/admin          dashboard admin
app/actions       server actions         components/        UI (booking, capster, admin, landing, ui)
lib/              supabase clients, auth, slot, zona waktu, tipe
supabase/         migrations, seed, tests
proxy.ts          refresh sesi + proteksi rute
```
