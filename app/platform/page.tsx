import Link from "next/link";
import { CalendarCheck, Check, Crown, Radio, Store } from "lucide-react";
import { PLAN_LIST, TRIAL_DAYS, planFeatures } from "@/lib/plans";
import { rupiah } from "@/lib/format";
import { buttonClass } from "@/components/ui/button";
import { PLATFORM } from "@/lib/constants";
import { Display, Eyebrow } from "@/components/ui/misc";

const FEATURES = [
  {
    icon: Store,
    title: "Website sendiri",
    body: "Setiap barbershop dapat alamat sendiri, misalnya namatoko.domain.com.",
  },
  { icon: CalendarCheck, title: "Booking + QR", body: "Cabang → layanan → capster → jam. Check-in pakai QR di kasir." },
  { icon: Radio, title: "Antrian live", body: "Status capster dan antrian tampil realtime untuk pelanggan." },
  { icon: Crown, title: "Membership & poin", body: "Tier, diskon otomatis, poin, referral, dan home service." },
];

export default function PlatformHome() {
  return (
    <section className="relative overflow-hidden bg-ink">
      <div className="grid-noise absolute inset-0" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Eyebrow className="text-pole-red-hi">SaaS barbershop multi-cabang</Eyebrow>
        <Display as="h1" className="mt-5 text-[clamp(4rem,11vw,9rem)] text-white">
          Barbershop kamu.
          <br />
          <span className="text-pole-red text-glow-red">Online</span> dalam{" "}
          <span className="text-pole-blue-hi text-glow-blue">sehari.</span>
        </Display>
        <p className="mt-6 max-w-2xl text-lg text-zinc-300">{PLATFORM.tagline}</p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link href="/daftar" className={buttonClass("primary", "lg")}>
            Coba gratis {TRIAL_DAYS} hari
          </Link>
          <Link href="#harga" className={buttonClass("outline", "lg")}>
            Lihat harga
          </Link>
        </div>
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-3xl border border-line bg-ink-2 p-5">
              <Icon className="size-6 text-pole-blue-hi" />
              <p className="mt-4 font-display text-3xl uppercase leading-none text-white">{title}</p>
              <p className="mt-2 text-sm text-zinc-400">{body}</p>
            </li>
          ))}
        </ul>

        <div id="harga" className="scroll-mt-20 pt-24">
          <Display as="h2" className="text-6xl text-white">
            Harga
          </Display>
          <p className="mt-3 text-zinc-400">
            Semua paket mulai dengan trial gratis {TRIAL_DAYS} hari (fitur Pro). Bayar per bulan via transfer, 12 bulan
            gratis 2 bulan.
          </p>
          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {PLAN_LIST.map((p) => (
              <div
                key={p.id}
                className={`flex flex-col rounded-3xl border bg-ink-2 p-6 ${p.id === "pro" ? "border-pole-red glow-red" : "border-line"}`}
              >
                <p className="font-display text-4xl uppercase text-white">{p.name}</p>
                <p className="mt-1 text-sm text-zinc-400">{p.blurb}</p>
                <p className="mt-5 font-display text-5xl text-white">
                  {rupiah(p.price)}
                  <span className="ml-1 font-sans text-sm text-zinc-500">/bulan</span>
                </p>
                <ul className="mt-6 flex-1 space-y-2">
                  {planFeatures(p).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-zinc-300">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" /> {f}
                    </li>
                  ))}
                </ul>
                <Link href="/daftar" className={buttonClass(p.id === "pro" ? "primary" : "outline", "md", "mt-8")}>
                  Mulai trial
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
