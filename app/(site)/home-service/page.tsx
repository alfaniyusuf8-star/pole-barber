import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarCheck, House, UserCheck } from "lucide-react";
import { getSessionProfile } from "@/lib/auth";
import { getBranches, getCatalog } from "@/lib/data/public";
import { HomeServiceForm } from "@/components/account/home-service-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, Display, Eyebrow, Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = {
  title: "Home service",
  description: "Capster datang ke rumah, kantor, atau venue acara. Harga khusus + biaya transport per cabang.",
};

const STEPS = [
  { icon: House, title: "Kirim request", text: "Pilih cabang terdekat, layanan, jumlah orang, dan jam yang kamu mau." },
  {
    icon: CalendarCheck,
    title: "Admin konfirmasi",
    text: "Admin cabang cek jadwal, menetapkan harga final, dan menugaskan capster.",
  },
  {
    icon: UserCheck,
    title: "Capster datang",
    text: "Status berubah jadi OTW, lalu selesai — poin loyalty tetap masuk.",
  },
];

export default function HomeServicePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      <Eyebrow className="text-pole-blue-hi">Home service</Eyebrow>
      <Display as="h1" className="mt-3 text-[clamp(3.5rem,9vw,8rem)] text-white">
        Kursi barber, <span className="text-pole-blue-hi text-glow-blue">di rumahmu.</span>
      </Display>
      <div className="mb-12 mt-10 grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <Card key={s.title}>
            <s.icon className="size-7 text-pole-blue-hi" />
            <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Langkah {i + 1}</p>
            <p className="font-display text-3xl uppercase leading-none text-white">{s.title}</p>
            <p className="mt-2 text-sm text-zinc-400">{s.text}</p>
          </Card>
        ))}
      </div>
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <HomeServiceRequest />
      </Suspense>
    </div>
  );
}

async function HomeServiceRequest() {
  const profile = await getSessionProfile();
  if (!profile) {
    return (
      <Card className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-4xl uppercase leading-none text-white">Masuk dulu untuk request</p>
          <p className="mt-2 text-sm text-zinc-400">Supaya admin bisa menghubungi kamu dan poinnya tercatat.</p>
        </div>
        <ButtonLink href="/login?next=/home-service" variant="blue">
          Masuk
        </ButtonLink>
      </Card>
    );
  }
  const [branches, catalog] = await Promise.all([getBranches(), getCatalog()]);
  return (
    <HomeServiceForm
      branches={branches.filter((b) => b.home_service_enabled)}
      catalog={catalog}
      defaults={{ name: profile.full_name, phone: profile.phone ?? "" }}
      serverNow={new Date().toISOString()}
    />
  );
}
