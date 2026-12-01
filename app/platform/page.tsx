import { CalendarCheck, Crown, Radio, Store } from "lucide-react";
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
        <p className="mt-4 inline-flex rounded-full border border-amber-500/45 bg-amber-500/15 px-4 py-2 font-mono text-xs uppercase tracking-[0.18em] text-amber-400">
          Pendaftaran mandiri segera dibuka
        </p>
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-3xl border border-line bg-ink-2 p-5">
              <Icon className="size-6 text-pole-blue-hi" />
              <p className="mt-4 font-display text-3xl uppercase leading-none text-white">{title}</p>
              <p className="mt-2 text-sm text-zinc-400">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
