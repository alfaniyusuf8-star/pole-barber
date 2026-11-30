import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AtSign, Award, MapPin } from "lucide-react";
import { getBranches, getCapsterBySlug, getLookbook } from "@/lib/data/public";
import { tzLabel } from "@/lib/time";
import { LiveCapsterStatus } from "@/components/capster/live-capster-status";
import { LookbookCard } from "@/components/lookbook/lookbook-card";
import { ButtonLink } from "@/components/ui/button";
import { CapsterAvatar, Display, EmptyState, Eyebrow, Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Profil capster" };

type Params = Promise<{ slug: string }>;

export default function CapsterProfilePage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <CapsterProfile params={params} />
      </Suspense>
    </div>
  );
}

async function CapsterProfile({ params }: { params: Params }) {
  const { slug } = await params;
  const capster = await getCapsterBySlug(decodeURIComponent(slug));
  if (!capster) notFound();
  const [branches, works] = await Promise.all([getBranches(), getLookbook({ capsterId: capster.id })]);
  const branch = branches.find((b) => b.id === capster.branch_id);

  return (
    <div className="space-y-16">
      <div className="grid items-center gap-10 lg:grid-cols-[auto_1fr]">
        <CapsterAvatar
          name={capster.name}
          photoUrl={capster.photo_url}
          status={capster.status}
          size="xl"
          className="mx-auto lg:mx-0"
        />
        <div>
          <Eyebrow className="text-pole-blue-hi">Capster · {branch?.name}</Eyebrow>
          <Display as="h1" className="mt-3 text-[clamp(3.5rem,9vw,8rem)] text-white">
            {capster.name}
          </Display>
          <div className="mt-4">
            <LiveCapsterStatus capsterId={capster.id} initial={capster.status} />
          </div>
          <p className="mt-6 max-w-2xl text-lg text-zinc-300">{capster.bio}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {capster.specialties.map((s) => (
              <span
                key={s}
                className="rounded-full border border-pole-red/50 bg-pole-red/10 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-pole-red-hi"
              >
                {s}
              </span>
            ))}
          </div>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm text-zinc-400">
            <div className="flex items-center gap-2">
              <Award className="size-4 text-amber-400" /> {capster.years_experience} tahun di kursi barber
            </div>
            {branch ? (
              <div className="flex items-center gap-2">
                <MapPin className="size-4 text-pole-red-hi" /> {branch.name} · {branch.open_time.slice(0, 5)}–
                {branch.close_time.slice(0, 5)} {tzLabel(branch.timezone)}
              </div>
            ) : null}
            {capster.instagram ? (
              <a
                href={`https://instagram.com/${capster.instagram.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-pole-blue-hi hover:underline"
              >
                <AtSign className="size-4" />
                {capster.instagram.replace(/^@/, "")}
              </a>
            ) : null}
          </dl>
          {branch ? (
            <ButtonLink href={`/booking?b=${branch.slug}&c=${capster.slug}#booking`} size="lg" className="mt-8">
              Booking dengan {capster.name.split(" ")[0]}
            </ButtonLink>
          ) : null}
        </div>
      </div>

      <section>
        <Display className="mb-6 text-5xl text-white">Karya {capster.name.split(" ")[0]}</Display>
        {works.length ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {works.map((w) => (
              <LookbookCard key={w.id} item={w} />
            ))}
          </div>
        ) : (
          <EmptyState title="Belum ada karya">Foto hasil potong akan muncul di sini.</EmptyState>
        )}
      </section>
    </div>
  );
}
