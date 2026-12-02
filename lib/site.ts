// Pengaturan tampilan website toko (Admin → Tampilan website).
// Disimpan sebagai JSON di public.site_settings (draft & published) dan SELALU
// dibaca lewat parseSite() supaya data lama / tidak lengkap tetap aman dirender.
import { z } from "zod";

export const TEMPLATES = [
  { id: "neon", name: "Neon", blurb: "Gelap, merah-biru menyala. Tegas & modern." },
  { id: "klasik", name: "Klasik", blurb: "Coklat espresso, krem & kuningan. Barbershop vintage." },
  { id: "minimal", name: "Minimal", blurb: "Terang dan bersih. Cocok untuk barbershop premium." },
] as const;
export type TemplateId = (typeof TEMPLATES)[number]["id"];

/** Warna aksen bawaan tiap template (utama, kedua). */
export const TEMPLATE_ACCENTS: Record<TemplateId, { primary: string; secondary: string }> = {
  neon: { primary: "#ff1f3d", secondary: "#2563ff" },
  klasik: { primary: "#b0322a", secondary: "#c9a227" },
  minimal: { primary: "#ea580c", secondary: "#0284c7" },
};

export const SECTION_IDS = [
  "booking",
  "status",
  "capster",
  "lookbook",
  "membership",
  "home_service",
  "about",
  "gallery",
  "testimonials",
  "faq",
  "locations",
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const SECTION_META: Record<
  SectionId,
  { label: string; title: string; eyebrow: string; nav?: string; description?: string; button?: string }
> = {
  booking: {
    label: "Booking",
    title: "Pilih cabang.",
    eyebrow: "Booking langsung di sini",
    nav: "Booking",
    description:
      "Form booking muncul tepat di bawah cabang yang kamu pilih. Belum masuk? Pilihanmu disimpan dan kamu kembali ke langkah konfirmasi setelah login.",
  },
  status: { label: "Status live", title: "Siapa yang kosong?", eyebrow: "Realtime", nav: "Status live" },
  capster: { label: "Capster", title: "Kenalan dulu.", eyebrow: "Tim kami", nav: "Capster", button: "Semua capster" },
  lookbook: {
    label: "Lookbook",
    title: "Mau model apa?",
    eyebrow: "Lookbook",
    nav: "Lookbook",
    button: "Buka lookbook",
  },
  membership: {
    label: "Loyalitas & membership",
    title: "Makin sering, makin untung.",
    eyebrow: "Program loyalitas",
    nav: "Membership",
    button: "Lihat program loyalitas",
  },
  home_service: {
    label: "Home service",
    title: "Capster datang ke rumah.",
    eyebrow: "Home service",
    nav: "Home service",
  },
  about: { label: "Tentang kami", title: "Tentang kami.", eyebrow: "Cerita kami", nav: "Tentang" },
  gallery: { label: "Galeri foto", title: "Suasana di kursi kami.", eyebrow: "Galeri" },
  testimonials: { label: "Testimoni", title: "Kata mereka.", eyebrow: "Testimoni" },
  faq: { label: "FAQ", title: "Sering ditanyakan.", eyebrow: "FAQ" },
  locations: { label: "Lokasi & jam buka", title: "Mampir ke sini.", eyebrow: "Lokasi", nav: "Lokasi" },
};

const DEFAULT_ORDER: { id: SectionId; visible: boolean }[] = [
  { id: "booking", visible: true },
  { id: "status", visible: true },
  { id: "capster", visible: true },
  { id: "lookbook", visible: true },
  { id: "membership", visible: true },
  { id: "home_service", visible: true },
  { id: "about", visible: false },
  { id: "gallery", visible: false },
  { id: "testimonials", visible: false },
  { id: "faq", visible: false },
  { id: "locations", visible: false },
];

const text = (max: number) => z.string().trim().max(max).catch("");
const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((v) => v.toLowerCase())
  .nullable()
  .catch(null);
/** Hanya URL http(s) — dipakai sebagai src <img>, tidak pernah di CSS. */
const imageUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => /^https?:\/\/[^\s"'<>()]+$/i.test(v))
  .nullable()
  .catch(null);
const digits = z
  .string()
  .transform((v) => v.replace(/[^\d+]/g, "").slice(0, 20))
  .catch("");
const handle = z
  .string()
  .trim()
  .transform((v) =>
    v
      .replace(/^https?:\/\/(www\.)?[^/]+\//i, "")
      .replace(/^@/, "")
      .replace(/[^a-zA-Z0-9._]/g, "")
      .slice(0, 40),
  )
  .catch("");

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .catch(undefined)
    .transform((v) => v || undefined);

const sectionSchema = z.object({
  id: z.enum(SECTION_IDS),
  visible: z.boolean().catch(true),
  title: optText(80),
  eyebrow: optText(60),
  description: optText(400),
  button: optText(30),
  nav: optText(24),
});

/** Tautan tombol promo: https://, wa.me, atau tautan di dalam situs (/... atau #...). */
const linkUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^(https?:\/\/[^\s"'<>]+|\/[^\s"'<>]*|#[a-zA-Z0-9_-]*)$/i.test(v))
  .catch("");
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .catch(null);

export const PROMO_FREQUENCIES = [
  { id: "every_visit", label: "Setiap kali pelanggan membuka website" },
  { id: "daily", label: "Sekali sehari" },
  { id: "once", label: "Sekali saja (sampai promo diganti)" },
] as const;

const promoSchema = z.object({
  enabled: z.boolean().catch(false).default(false),
  style: z.enum(["popup", "bar"]).catch("popup").default("popup"),
  title: text(80).default(""),
  body: text(300).default(""),
  image_url: imageUrl.default(null),
  button_label: text(30).default(""),
  button_url: linkUrl.default(""),
  starts_on: isoDate.default(null),
  ends_on: isoDate.default(null),
  frequency: z.enum(["every_visit", "daily", "once"]).catch("daily").default("daily"),
});
export type Promo = z.infer<typeof promoSchema>;
const EMPTY_PROMO: Promo = {
  enabled: false,
  style: "popup",
  title: "",
  body: "",
  image_url: null,
  button_label: "",
  button_url: "",
  starts_on: null,
  ends_on: null,
  frequency: "daily",
};

export const siteSchema = z.object({
  template: z.enum(["neon", "klasik", "minimal"]).catch("neon"),
  accent: hex.default(null),
  accent2: hex.default(null),
  logo_url: imageUrl.default(null),
  hero: z
    .object({
      eyebrow: text(80).default(""),
      title: text(120).default(""),
      subtitle: text(300).default(""),
      cta_label: text(30).default(""),
      cta2_label: text(30).default(""),
      image_url: imageUrl.default(null),
    })
    .catch({ eyebrow: "", title: "", subtitle: "", cta_label: "", cta2_label: "", image_url: null })
    .default({ eyebrow: "", title: "", subtitle: "", cta_label: "", cta2_label: "", image_url: null }),
  sections: z
    .array(z.unknown())
    .max(30)
    .catch([])
    .default([])
    .transform((a) =>
      a.flatMap((x) => {
        const r = sectionSchema.safeParse(x);
        return r.success ? [r.data] : [];
      }),
    ),
  about: z
    .object({ body: text(2000).default(""), image_url: imageUrl.default(null) })
    .catch({ body: "", image_url: null })
    .default({ body: "", image_url: null }),
  gallery: z
    .array(imageUrl)
    .max(24)
    .catch([])
    .default([])
    .transform((a) => a.filter((u): u is string => Boolean(u))),
  testimonials: z
    .array(
      z.object({
        name: text(60),
        text: text(400),
        rating: z.coerce.number().int().min(1).max(5).catch(5),
      }),
    )
    .max(12)
    .catch([])
    .default([])
    .transform((a) => a.filter((t) => t.name && t.text)),
  faq: z
    .array(z.object({ q: text(160), a: text(800) }))
    .max(20)
    .catch([])
    .default([])
    .transform((a) => a.filter((f) => f.q && f.a)),
  social: z
    .object({
      instagram: handle.default(""),
      tiktok: handle.default(""),
      facebook: handle.default(""),
      whatsapp: digits.default(""),
    })
    .catch({ instagram: "", tiktok: "", facebook: "", whatsapp: "" })
    .default({ instagram: "", tiktok: "", facebook: "", whatsapp: "" }),
  whatsapp_float: z.boolean().catch(false).default(false),
  seo: z
    .object({ title: text(70).default(""), description: text(160).default(""), image_url: imageUrl.default(null) })
    .catch({ title: "", description: "", image_url: null })
    .default({ title: "", description: "", image_url: null }),
  hide_badge: z.boolean().catch(false).default(false),
  footer: z
    .object({ tagline: text(300).default("") })
    .catch({ tagline: "" })
    .default({ tagline: "" }),
  promo: promoSchema.catch(EMPTY_PROMO).default(EMPTY_PROMO),
});
export type SiteSettings = Omit<z.infer<typeof siteSchema>, "sections"> & { sections: SiteSection[] };
export type SiteSection = {
  id: SectionId;
  visible: boolean;
  title?: string;
  eyebrow?: string;
  description?: string;
  button?: string;
  nav?: string;
};
export const SECTION_TEXT_FIELDS = ["eyebrow", "title", "description", "button", "nav"] as const;

export const DEFAULT_HERO = {
  title: "Potong\n*tegas.*\nAntri _jelas._",
  subtitle:
    "Pilih cabang, layanan, capster, dan jam dalam satu layar. Lihat siapa yang kosong dan berapa yang antri — live, detik ini juga.",
  cta_label: "Booking sekarang",
  cta2_label: "Status live",
};
export const DEFAULT_FOOTER_TAGLINE = "Booking online, antrian live, dan capster yang bisa kamu pilih sendiri.";

/** Data apa pun (null, JSON lama, kiriman form) -> pengaturan lengkap & valid. */
export function parseSite(raw: unknown): SiteSettings {
  const s = siteSchema.parse(raw && typeof raw === "object" ? raw : {});
  // Urutan section: yang tersimpan dulu (tanpa duplikat), lalu section yang belum ada.
  const seen = new Set<SectionId>();
  const sections: SiteSection[] = [];
  for (const sec of s.sections) {
    if (seen.has(sec.id)) continue;
    seen.add(sec.id);
    const clean: SiteSection = { id: sec.id, visible: sec.visible };
    for (const k of SECTION_TEXT_FIELDS) if (sec[k]) clean[k] = sec[k];
    sections.push(clean);
  }
  for (const d of DEFAULT_ORDER) if (!seen.has(d.id)) sections.push({ ...d });
  return { ...s, sections };
}

export function heroText(s: SiteSettings) {
  return {
    title: s.hero.title || DEFAULT_HERO.title,
    subtitle: s.hero.subtitle || DEFAULT_HERO.subtitle,
    cta_label: s.hero.cta_label || DEFAULT_HERO.cta_label,
    cta2_label: s.hero.cta2_label || DEFAULT_HERO.cta2_label,
  };
}

/**
 * Judul hero: baris dipisah Enter, *kata* = warna utama, _kata_ = warna kedua.
 * Dikembalikan sebagai token (bukan HTML) -> aman dari injeksi.
 */
export function parseHeroTitle(title: string): { text: string; tone: "plain" | "primary" | "secondary" }[][] {
  return title
    .split(/\r?\n/)
    .slice(0, 5)
    .map((line) => {
      const out: { text: string; tone: "plain" | "primary" | "secondary" }[] = [];
      const re = /\*([^*]+)\*|_([^_]+)_/g;
      let last = 0;
      for (let m = re.exec(line); m; m = re.exec(line)) {
        if (m.index > last) out.push({ text: line.slice(last, m.index), tone: "plain" });
        out.push({ text: (m[1] ?? m[2])!, tone: m[1] ? "primary" : "secondary" });
        last = m.index + m[0].length;
      }
      if (last < line.length) out.push({ text: line.slice(last), tone: "plain" });
      return out;
    });
}

export function sectionTitle(s: SiteSettings, id: SectionId) {
  return sectionText(s, id).title;
}

/** Semua teks satu section: isian owner, kalau kosong pakai bawaan. */
export function sectionText(s: SiteSettings, id: SectionId) {
  const sec = s.sections.find((x) => x.id === id);
  const meta = SECTION_META[id];
  return {
    eyebrow: sec?.eyebrow || meta.eyebrow,
    title: sec?.title || meta.title,
    description: sec?.description || meta.description || "",
    button: sec?.button || meta.button || "",
    nav: sec?.nav || meta.nav || "",
  };
}

/** Kunci penyimpanan "sudah ditutup" — berubah kalau isi promo diubah, jadi promo baru muncul lagi. */
export function promoKey(p: Promo) {
  const src = JSON.stringify([
    p.style,
    p.title,
    p.body,
    p.image_url,
    p.button_label,
    p.button_url,
    p.starts_on,
    p.ends_on,
  ]);
  let h = 5381;
  for (let i = 0; i < src.length; i++) h = ((h << 5) + h + src.charCodeAt(i)) | 0;
  return `pb_promo_${(h >>> 0).toString(36)}`;
}

/** Promo layak tampil pada tanggal ini (YYYY-MM-DD, zona waktu pengunjung). */
export function promoActive(p: Promo, today: string) {
  if (!p.enabled || !(p.title || p.body || p.image_url)) return false;
  if (p.starts_on && today < p.starts_on) return false;
  if (p.ends_on && today > p.ends_on) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Warna tema
// ---------------------------------------------------------------------------
function mix(hexColor: string, target: [number, number, number], amount: number) {
  const n = parseInt(hexColor.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return `#${c
    .map((v, i) => Math.round(v + (target[i]! - v) * amount))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}
const lighten = (h: string, a: number) => mix(h, [255, 255, 255], a);
const darken = (h: string, a: number) => mix(h, [0, 0, 0], a);

const PALETTES: Record<TemplateId, Record<string, string>> = {
  neon: {},
  klasik: {
    "--color-ink": "#17110d",
    "--color-ink-2": "#1f1712",
    "--color-ink-3": "#2a2019",
    "--color-ink-4": "#352a21",
    "--color-line": "#4a3b2f",
    "--color-paper": "#f4ead8",
    "--color-paper-2": "#e9dcc4",
    "--color-paper-line": "#cdb995",
  },
  minimal: {
    "--color-ink": "#fafaf9",
    "--color-ink-2": "#ffffff",
    "--color-ink-3": "#f4f4f5",
    "--color-ink-4": "#e4e4e7",
    "--color-line": "#e4e4e7",
    "--color-paper": "#18181b",
    "--color-paper-2": "#27272a",
    "--color-paper-line": "#3f3f46",
    "--color-white": "#18181b",
    "--color-black": "#fafafa",
    "--color-zinc-50": "#09090b",
    "--color-zinc-100": "#18181b",
    "--color-zinc-200": "#27272a",
    "--color-zinc-300": "#3f3f46",
    "--color-zinc-400": "#52525b",
    "--color-zinc-500": "#71717a",
    "--color-zinc-600": "#a1a1aa",
    "--color-zinc-700": "#d4d4d8",
    "--color-zinc-800": "#e4e4e7",
    "--color-zinc-900": "#f4f4f5",
    "--color-zinc-950": "#fafafa",
    "--color-emerald-400": "#047857",
    "--color-amber-400": "#b45309",
    "--color-amber-300": "#92400e",
  },
};

/** Variabel CSS untuk template + aksen. Nilai hex sudah tervalidasi (aman disisipkan ke <style>). */
export function themeVars(s: SiteSettings): Record<string, string> {
  const base = TEMPLATE_ACCENTS[s.template];
  const p = s.accent ?? base.primary;
  const q = s.accent2 ?? base.secondary;
  const light = s.template === "minimal";
  return {
    ...PALETTES[s.template],
    "--color-pole-red": p,
    // -hi = teks aksen di atas latar "ink", -deep = di atas latar "paper"
    "--color-pole-red-hi": light ? darken(p, 0.18) : lighten(p, 0.3),
    "--color-pole-red-deep": light ? lighten(p, 0.3) : darken(p, 0.18),
    "--color-pole-blue": q,
    "--color-pole-blue-hi": light ? darken(q, 0.18) : lighten(q, 0.35),
    "--color-pole-blue-deep": light ? lighten(q, 0.35) : darken(q, 0.2),
  };
}

export function themeCss(s: SiteSettings): string {
  const vars = Object.entries(themeVars(s))
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  const scheme = s.template === "minimal" ? "light" : "dark";
  return `:root{${vars};color-scheme:${scheme}}`;
}

/** Nomor WA -> 62xxxx untuk wa.me */
export function waNumber(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (!d) return "";
  return d.startsWith("0") ? `62${d.slice(1)}` : d;
}
