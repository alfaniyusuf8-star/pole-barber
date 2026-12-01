import Link from "next/link";
import { getCurrentTenant } from "@/lib/tenant";
import { getSessionProfile } from "@/lib/auth";
import { PLANS, subscriptionState } from "@/lib/plans";
import { cn } from "@/lib/format";

/** Pengingat trial / masa aktif di atas semua halaman admin. */
export async function SubscriptionBanner() {
  const [tenant, profile] = await Promise.all([getCurrentTenant(), getSessionProfile()]);
  const s = subscriptionState(tenant);
  const owner = profile?.role === "admin" && profile.branch_id === null;

  let tone: "blue" | "amber" | "red" | null = null;
  let text = "";
  if (s.phase === "trial") {
    tone = s.daysLeft != null && s.daysLeft <= 3 ? "amber" : "blue";
    text = `Trial gratis paket ${PLANS.pro.name}: ${s.daysLeft} hari lagi.`;
  } else if (s.phase === "active" && s.daysLeft != null && s.daysLeft <= 7) {
    tone = "amber";
    text = `Paket ${PLANS[s.plan].name} berakhir ${s.daysLeft} hari lagi.`;
  } else if (s.phase === "grace") {
    tone = "red";
    text = `Masa aktif sudah habis. Website booking akan dinonaktifkan dalam ${s.daysLeft} hari.`;
  } else if (s.phase === "expired") {
    tone = "red";
    text = "Website booking sedang nonaktif karena langganan habis. Data kamu aman.";
  } else if (s.phase === "suspended") {
    tone = "red";
    text = "Toko ini dinonaktifkan oleh pengelola platform. Hubungi kami untuk info lebih lanjut.";
  }
  if (!tone) return null;

  return (
    <div
      role="status"
      data-testid="subscription-banner"
      className={cn(
        "mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm",
        tone === "blue" && "border-pole-blue/50 bg-pole-blue/10 text-pole-blue-hi",
        tone === "amber" && "border-amber-500/45 bg-amber-500/10 text-amber-300",
        tone === "red" && "border-pole-red/50 bg-pole-red/10 text-pole-red-hi",
      )}
    >
      <span>{text}</span>
      {owner && s.phase !== "suspended" ? (
        <Link href="/admin/billing" className="font-semibold text-white underline underline-offset-4">
          {s.phase === "trial" ? "Pilih paket" : "Bayar sekarang"}
        </Link>
      ) : null}
    </div>
  );
}
