// Paket langganan platform. Harga & batas di sini HARUS sama dengan
// public.plan_limits() di migrasi 20261201200000_subscriptions.sql.

export type PlanId = "basic" | "pro" | "bisnis";

export interface Plan {
  id: PlanId;
  name: string;
  price: number; // per bulan
  maxBranches: number | null;
  maxCapsters: number | null;
  points: boolean;
  homeService: boolean;
  customDomain: boolean;
  blurb: string;
}

export const PLANS: Record<PlanId, Plan> = {
  basic: {
    id: "basic",
    name: "Basic",
    price: 99_000,
    maxBranches: 1,
    maxCapsters: 3,
    points: false,
    homeService: false,
    customDomain: false,
    blurb: "Untuk barbershop satu cabang.",
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 249_000,
    maxBranches: 3,
    maxCapsters: 15,
    points: true,
    homeService: true,
    customDomain: true,
    blurb: "Multi-cabang dengan semua fitur.",
  },
  bisnis: {
    id: "bisnis",
    name: "Bisnis",
    price: 499_000,
    maxBranches: null,
    maxCapsters: null,
    points: true,
    homeService: true,
    customDomain: true,
    blurb: "Jaringan besar tanpa batas cabang & capster.",
  },
};
export const PLAN_LIST = [PLANS.basic, PLANS.pro, PLANS.bisnis];

export function isPlanId(v: unknown): v is PlanId {
  return v === "basic" || v === "pro" || v === "bisnis";
}

/** Lama bayar -> jumlah bulan yang ditagih (12 bulan = bayar 10). */
export const BILLING_PERIODS = [
  { months: 1, charged: 1, label: "1 bulan" },
  { months: 3, charged: 3, label: "3 bulan" },
  { months: 6, charged: 6, label: "6 bulan" },
  { months: 12, charged: 10, label: "12 bulan (gratis 2 bulan)" },
] as const;
export type BillingMonths = (typeof BILLING_PERIODS)[number]["months"];

export function periodPrice(plan: PlanId, months: number): number | null {
  const p = BILLING_PERIODS.find((x) => x.months === months);
  return p ? PLANS[plan].price * p.charged : null;
}

export function planFeatures(p: Plan): string[] {
  return [
    p.maxBranches ? `${p.maxBranches} cabang` : "Cabang tanpa batas",
    p.maxCapsters ? `${p.maxCapsters} capster aktif` : "Capster tanpa batas",
    "Website + booking online + QR check-in",
    "Antrian live & konsol capster",
    "Kartu stamp & voucher",
    ...(p.points ? ["Poin, tier & membership berbayar"] : []),
    ...(p.homeService ? ["Home service"] : []),
    ...(p.customDomain ? ["Domain sendiri (namatoko.com)"] : []),
  ];
}

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 3;
const DAY = 86_400_000;

export type SubscriptionPhase = "trial" | "active" | "free" | "grace" | "expired" | "suspended";

export interface SubscriptionState {
  phase: SubscriptionPhase;
  /** Paket yang berlaku sekarang (trial = pro). */
  plan: PlanId;
  /** Akhir trial / masa aktif (null = tanpa batas). */
  endsAt: Date | null;
  /** Hari tersisa sampai endsAt (trial/active) atau sampai toko dinonaktifkan (grace). */
  daysLeft: number | null;
}

/** Status langganan efektif. Dipakai proxy (blokir toko) dan halaman admin (banner). */
export function subscriptionState(
  t: { status: string; plan?: string | null; trial_ends_at: string | null; paid_until?: string | null },
  now = Date.now(),
): SubscriptionState {
  const plan: PlanId = t.status === "trial" ? "pro" : isPlanId(t.plan) ? t.plan : "basic";
  if (t.status === "suspended") return { phase: "suspended", plan, endsAt: null, daysLeft: null };
  const endIso = t.status === "trial" ? t.trial_ends_at : (t.paid_until ?? null);
  if (!endIso) {
    // trial tanpa tanggal tidak terjadi lewat pendaftaran; active tanpa paid_until = gratis selamanya
    return { phase: t.status === "trial" ? "trial" : "free", plan, endsAt: null, daysLeft: null };
  }
  const end = new Date(endIso);
  const left = end.getTime() - now;
  if (left > 0) {
    return { phase: t.status === "trial" ? "trial" : "active", plan, endsAt: end, daysLeft: Math.ceil(left / DAY) };
  }
  const graceLeft = left + GRACE_DAYS * DAY;
  if (graceLeft > 0) return { phase: "grace", plan, endsAt: end, daysLeft: Math.ceil(graceLeft / DAY) };
  return { phase: "expired", plan, endsAt: end, daysLeft: 0 };
}

/** Toko ditutup untuk pelanggan (admin tetap bisa masuk untuk membayar). */
export function isBlocked(state: SubscriptionState) {
  return state.phase === "expired" || state.phase === "suspended";
}
