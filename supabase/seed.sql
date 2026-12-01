-- =====================================================================
--  DATA DEMO (opsional) — toko "pole": 3 cabang, layanan + harga per cabang,
--  9 capster, tier membership, lookbook. Aman dijalankan ulang.
-- =====================================================================

insert into public.tenants (id, slug, name, short_name, tagline, payment_instructions, status, plan, loyalty_points_enabled)
values (
  '0a000000-0000-4000-8000-000000000001', 'pole', 'POLE BARBER CO.', 'POLE', 'Potong tegas. Antri jelas.',
  array[
    'Transfer ke BCA 123 456 7890 a.n. PT Pole Barber Indonesia',
    'atau scan QRIS / bayar tunai di kasir cabang mana saja',
    'Tulis nama + nomor HP di catatan transfer, lalu isi referensi di form'
  ],
  'active',
  'bisnis',
  true
)
on conflict (id) do nothing;

insert into public.branches
  (tenant_id, id, slug, name, address, city, phone, maps_url, timezone, open_time, close_time,
   slot_minutes, home_service_enabled, home_service_fee, sort_order)
values
  ('0a000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000001', 'kemang', 'Kemang', 'Jl. Kemang Raya No. 18', 'Jakarta Selatan',
   '0812-1000-1801', 'https://maps.google.com/?q=Kemang+Raya+Jakarta', 'Asia/Jakarta', '10:00', '22:00',
   30, true, 35000, 1),
  ('0a000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000002', 'dago', 'Dago', 'Jl. Ir. H. Juanda No. 77', 'Bandung',
   '0812-2000-7702', 'https://maps.google.com/?q=Dago+Bandung', 'Asia/Jakarta', '09:00', '21:00',
   30, true, 25000, 2),
  ('0a000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000003', 'seminyak', 'Seminyak', 'Jl. Kayu Aya No. 9', 'Badung, Bali',
   '0812-3000-0903', 'https://maps.google.com/?q=Seminyak+Bali', 'Asia/Makassar', '10:00', '22:00',
   30, false, 0, 3)
on conflict (id) do nothing;

insert into public.services
  (tenant_id, id, branch_id, slug, name, description, category, duration_min, base_price, home_service_available, sort_order)
values
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000001', null, 'signature-cut', 'Signature Cut',
   'Konsultasi gaya, potong presisi, keramas, hot towel, styling.', 'haircut', 45, 85000, true, 1),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000002', null, 'classic-cut', 'Classic Cut',
   'Potong rapi standar + styling cepat.', 'haircut', 30, 60000, true, 2),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000003', null, 'skin-fade', 'Skin Fade',
   'Fade sampai kulit dengan transisi halus, detail line-up.', 'haircut', 45, 95000, true, 3),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000004', null, 'beard-sculpt', 'Beard Sculpt',
   'Bentuk & rapikan jenggot, line-up pisau, beard oil.', 'beard', 20, 45000, true, 4),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000005', null, 'cut-beard-combo', 'Cut + Beard Combo',
   'Signature cut plus beard sculpt dalam satu sesi.', 'combo', 60, 130000, true, 5),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000006', null, 'kids-cut', 'Kids Cut',
   'Untuk anak sampai 12 tahun. Sabar, cepat, rapi.', 'haircut', 30, 50000, true, 6),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000007', null, 'hot-towel-shave', 'Hot Towel Shave',
   'Cukur bersih pakai pisau dengan hot towel klasik.', 'shave', 30, 70000, false, 7),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000008', null, 'color-highlight', 'Color / Highlight',
   'Pewarnaan penuh atau highlight, termasuk konsultasi warna.', 'color', 90, 250000, false, 8),
  ('0a000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000009', '11111111-1111-4111-8111-000000000003', 'surf-salt-reset', 'Surf Salt Reset',
   'Eksklusif Seminyak: scalp detox setelah laut + potong + styling matte.', 'combo', 60, 150000, false, 9)
on conflict (id) do nothing;

insert into public.branch_service_prices (branch_id, service_id, price, home_service_price, is_available)
values
  -- Kemang (premium)
  ('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', 95000, 140000, true),
  ('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000002', 65000, 100000, true),
  ('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000003', 105000, 155000, true),
  ('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000005', 145000, 210000, true),
  -- Dago (lebih terjangkau)
  ('11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000001', 75000, 110000, true),
  ('11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000002', 50000, 80000, true),
  ('11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000003', 85000, 125000, true),
  ('11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000005', 115000, 170000, true),
  ('11111111-1111-4111-8111-000000000002', '22222222-2222-4222-8222-000000000006', 40000, 65000, true),
  -- Seminyak
  ('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000001', 110000, null, true),
  ('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000003', 120000, null, true),
  ('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000006', 60000, null, false)
on conflict (branch_id, service_id) do nothing;

insert into public.capsters
  (id, branch_id, slug, name, bio, specialties, instagram, years_experience, status,
   accepts_home_service, sort_order)
values
  ('33333333-3333-4333-8333-000000000001', '11111111-1111-4111-8111-000000000001', 'raka', 'Raka Pratama',
   'Obsesi sama transisi fade yang mulus. Dulu barber kapal pesiar, sekarang pegang kursi nomor satu di Kemang.',
   array['Skin Fade', 'Taper', 'Beard Sculpt'], 'raka.cuts', 7, 'available', true, 1),
  ('33333333-3333-4333-8333-000000000002', '11111111-1111-4111-8111-000000000001', 'dimas', 'Dimas Arya',
   'Spesialis volume: pompadour, quiff, textured crop. Detail styling sampai helai terakhir.',
   array['Pompadour', 'Textured Crop', 'Hard Part'], 'dimas.arya', 5, 'busy', false, 2),
  ('33333333-3333-4333-8333-000000000003', '11111111-1111-4111-8111-000000000001', 'bayu', 'Bayu Saputra',
   'Sepuluh tahun di kursi barber. Gaya klasik dan hot towel shave paling rapi se-Jaksel.',
   array['Classic Cut', 'Hot Towel Shave', 'Gentleman Side Part'], 'bayu.barber', 10, 'break', true, 3),
  ('33333333-3333-4333-8333-000000000004', '11111111-1111-4111-8111-000000000002', 'gilang', 'Gilang Ramadhan',
   'Anak Bandung asli. Undercut, two block, dan French crop yang tegas.',
   array['Undercut', 'Two Block', 'French Crop'], 'gilang.cut', 4, 'available', true, 1),
  ('33333333-3333-4333-8333-000000000005', '11111111-1111-4111-8111-000000000002', 'fajar', 'Fajar Nugraha',
   'Cepat dan presisi. Favorit keluarga karena sabar dengan pelanggan cilik.',
   array['Buzz Cut', 'Crew Cut', 'Kids Cut'], 'fajar.nugraha', 6, 'available', true, 2),
  ('33333333-3333-4333-8333-000000000006', '11111111-1111-4111-8111-000000000002', 'rizky', 'Rizky Maulana',
   'Rambut ikal dan tekstur adalah taman bermainnya. Mullet modern juga bisa.',
   array['Curly Styling', 'Modern Mullet', 'Texturizing'], 'rizky.texture', 3, 'off', false, 3),
  ('33333333-3333-4333-8333-000000000007', '11111111-1111-4111-8111-000000000003', 'komang', 'Komang Adi',
   'Gaya santai ala pantai: surfer shag, textured crop, potongan yang tetap keren setelah kena ombak.',
   array['Surfer Shag', 'Textured Crop', 'Long Layer'], 'komang.adi', 8, 'available', false, 1),
  ('33333333-3333-4333-8333-000000000008', '11111111-1111-4111-8111-000000000003', 'made', 'Made Wira',
   'Burst fade dan design line. Kalau mau sesuatu yang beda, duduk di kursinya.',
   array['Burst Fade', 'Design Line', 'Skin Fade'], 'made.wira', 6, 'busy', false, 2),
  ('33333333-3333-4333-8333-000000000009', '11111111-1111-4111-8111-000000000003', 'joshua', 'Joshua Tan',
   'Colorist. Platinum, ash, sampai highlight halus yang tetap natural.',
   array['Color', 'Highlight', 'Bleach'], 'joshua.color', 5, 'off', false, 3)
on conflict (id) do nothing;

insert into public.membership_tiers
  (tenant_id, id, code, name, min_points, price, duration_days, discount_percent, point_multiplier, perks, accent, sort_order)
values
  ('0a000000-0000-4000-8000-000000000001', '44444444-4444-4444-8444-000000000001', 'bronze', 'Bronze', 0, 0, 30, 0, 1.00,
   array['1 poin tiap Rp1.000', 'Kode referral pribadi', 'Riwayat potong tersimpan'], 'zinc', 1),
  ('0a000000-0000-4000-8000-000000000001', '44444444-4444-4444-8444-000000000002', 'silver', 'Silver', 500, 49000, 30, 5, 1.20,
   array['Diskon 5% semua layanan', 'Poin x1.2', 'Reminder potong rutin'], 'blue', 2),
  ('0a000000-0000-4000-8000-000000000001', '44444444-4444-4444-8444-000000000003', 'gold', 'Gold', 1500, 99000, 30, 10, 1.50,
   array['Diskon 10% semua layanan', 'Poin x1.5', 'Hot towel gratis tiap kunjungan'], 'red', 3),
  ('0a000000-0000-4000-8000-000000000001', '44444444-4444-4444-8444-000000000004', 'platinum', 'Platinum', 4000, 199000, 30, 15, 2.00,
   array['Diskon 15% semua layanan', 'Poin x2', 'Minuman & hot towel gratis', 'Prioritas capster favorit'], 'white', 4)
on conflict (id) do nothing;

insert into public.lookbook_items (id, branch_id, capster_id, title, category, description, is_featured, sort_order)
values
  ('55555555-5555-4555-8555-000000000001', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000001',
   'Low Skin Fade + Textured Top', 'fade', 'Fade rendah sampai kulit, atas dibiarkan bertekstur.', true, 1),
  ('55555555-5555-4555-8555-000000000002', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000002',
   'Mid Taper Crop', 'crop', 'Crop pendek dengan taper medium, gampang di-styling.', false, 2),
  ('55555555-5555-4555-8555-000000000003', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000002',
   'Classic Pompadour', 'pompadour', 'Volume tinggi, sisi tipis, finishing glossy.', true, 3),
  ('55555555-5555-4555-8555-000000000004', '11111111-1111-4111-8111-000000000002', '33333333-3333-4333-8333-000000000004',
   'Two Block Undercut', 'undercut', 'Undercut tegas ala Korea, poni jatuh natural.', true, 4),
  ('55555555-5555-4555-8555-000000000005', '11111111-1111-4111-8111-000000000002', '33333333-3333-4333-8333-000000000005',
   'Buzz Cut 3mm', 'buzz', 'Rata 3mm, bersih, nol perawatan.', false, 5),
  ('55555555-5555-4555-8555-000000000006', '11111111-1111-4111-8111-000000000002', '33333333-3333-4333-8333-000000000006',
   'Curly Fringe', 'curly', 'Ikal dipertahankan, poni dibentuk ke depan.', false, 6),
  ('55555555-5555-4555-8555-000000000007', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000003',
   'Sculpted Full Beard', 'beard', 'Jenggot penuh dengan garis pipi tajam.', false, 7),
  ('55555555-5555-4555-8555-000000000008', '11111111-1111-4111-8111-000000000003', '33333333-3333-4333-8333-000000000007',
   'Surfer Shag', 'long', 'Layer panjang bertekstur, kesan santai pantai.', true, 8),
  ('55555555-5555-4555-8555-000000000009', '11111111-1111-4111-8111-000000000003', '33333333-3333-4333-8333-000000000008',
   'Burst Fade Mohawk', 'fade', 'Burst fade melingkar telinga, garis tengah tegas.', false, 9),
  ('55555555-5555-4555-8555-000000000010', '11111111-1111-4111-8111-000000000003', '33333333-3333-4333-8333-000000000009',
   'Platinum Highlight', 'color', 'Highlight platinum di atas crop pendek.', false, 10),
  ('55555555-5555-4555-8555-000000000011', '11111111-1111-4111-8111-000000000002', '33333333-3333-4333-8333-000000000004',
   'French Crop Blunt', 'crop', 'Poni lurus tegas, sisi skin fade.', false, 11),
  ('55555555-5555-4555-8555-000000000012', '11111111-1111-4111-8111-000000000001', '33333333-3333-4333-8333-000000000001',
   'Hard Part Side Sweep', 'pompadour', 'Garis belah tajam, disisir ke samping.', false, 12)
on conflict (id) do nothing;

-- Pastikan setiap cabang punya baris antrian live & angkanya akurat.
select public.refresh_branch_queue_live(id) from public.branches;
