import type { BookingStatus, CapsterStatus, HomeServiceStatus, MembershipStatus } from "@/lib/types";

export const BRAND = {
  name: "POLE BARBER CO.",
  short: "POLE",
  tagline: "Potong tegas. Antri jelas.",
  paymentInstructions: [
    "Transfer ke BCA 123 456 7890 a.n. PT Pole Barber Indonesia",
    "atau scan QRIS / bayar tunai di kasir cabang mana saja",
    "Tulis nama + nomor HP di catatan transfer, lalu isi referensi di form",
  ],
} as const;

export type Tone = "green" | "red" | "blue" | "amber" | "zinc" | "white";

/** Pola kontras untuk latar hitam: bg-X/15 + text-X-400 + border-X/40 (bukan pastel tema terang). */
export const TONE_BADGE: Record<Tone, string> = {
  green: "bg-emerald-500/15 text-emerald-400 border-emerald-500/45",
  red: "bg-pole-red/15 text-pole-red-hi border-pole-red/50",
  blue: "bg-pole-blue/15 text-pole-blue-hi border-pole-blue/50",
  amber: "bg-amber-500/15 text-amber-400 border-amber-500/45",
  zinc: "bg-zinc-500/15 text-zinc-300 border-zinc-500/40",
  white: "bg-white/10 text-white border-white/40",
};

export const TONE_GLOW: Record<Tone, string> = {
  green: "glow-green",
  red: "glow-red",
  blue: "glow-blue",
  amber: "glow-amber",
  zinc: "",
  white: "glow-white",
};

export const TONE_DOT: Record<Tone, string> = {
  green: "bg-emerald-400",
  red: "bg-pole-red",
  blue: "bg-pole-blue",
  amber: "bg-amber-400",
  zinc: "bg-zinc-500",
  white: "bg-white",
};

export const CAPSTER_STATUS: Record<CapsterStatus, { label: string; tone: Tone; hint: string }> = {
  available: { label: "Kosong", tone: "green", hint: "Siap potong sekarang" },
  busy: { label: "Sibuk", tone: "red", hint: "Sedang menangani customer" },
  break: { label: "Istirahat", tone: "amber", hint: "Sebentar lagi kembali" },
  off: { label: "Off", tone: "zinc", hint: "Tidak bertugas" },
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone }> = {
  pending: { label: "Menunggu", tone: "amber" },
  confirmed: { label: "Terkonfirmasi", tone: "blue" },
  checked_in: { label: "Check-in · antri", tone: "amber" },
  in_progress: { label: "Sedang dipotong", tone: "red" },
  completed: { label: "Selesai", tone: "green" },
  cancelled: { label: "Batal", tone: "zinc" },
  no_show: { label: "Tidak datang", tone: "zinc" },
};

export const HOME_SERVICE_STATUS: Record<HomeServiceStatus, { label: string; tone: Tone }> = {
  requested: { label: "Menunggu konfirmasi", tone: "amber" },
  confirmed: { label: "Dikonfirmasi", tone: "blue" },
  assigned: { label: "Capster ditugaskan", tone: "blue" },
  on_the_way: { label: "Capster OTW", tone: "red" },
  completed: { label: "Selesai", tone: "green" },
  cancelled: { label: "Batal", tone: "zinc" },
};

export const MEMBERSHIP_STATUS: Record<MembershipStatus, { label: string; tone: Tone }> = {
  pending: { label: "Menunggu konfirmasi", tone: "amber" },
  active: { label: "Aktif", tone: "green" },
  rejected: { label: "Ditolak", tone: "red" },
  cancelled: { label: "Dibatalkan", tone: "zinc" },
};

export const LOOKBOOK_CATEGORIES: Record<string, string> = {
  fade: "Fade",
  crop: "Crop",
  pompadour: "Pompadour",
  undercut: "Undercut",
  buzz: "Buzz",
  curly: "Curly",
  beard: "Beard",
  long: "Long",
  color: "Color",
};

export const TIER_ACCENT: Record<string, { ring: string; text: string; glow: string }> = {
  zinc: { ring: "border-zinc-500/50", text: "text-zinc-300", glow: "" },
  blue: { ring: "border-pole-blue", text: "text-pole-blue-hi", glow: "glow-blue" },
  red: { ring: "border-pole-red", text: "text-pole-red-hi", glow: "glow-red" },
  white: { ring: "border-white", text: "text-white", glow: "glow-white" },
};

export const PAYMENT_METHODS = {
  transfer: "Transfer bank",
  qris: "QRIS",
  cash: "Tunai di kasir",
} as const;
