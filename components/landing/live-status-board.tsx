"use client";

import Link from "next/link";
import { Radio } from "lucide-react";
import { useLiveBoard } from "@/components/realtime/use-live-board";
import { Badge, CapsterStatusBadge } from "@/components/ui/badge";
import { CapsterAvatar } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/format";
import { formatTime, tzLabel } from "@/lib/time";
import type { Branch, Capster, QueueCount } from "@/lib/types";

export function LiveStatusBoard({
  branches,
  capsters: initialCapsters,
  queue: initialQueue,
  tenantId,
}: {
  branches: Branch[];
  capsters: Capster[];
  queue: QueueCount[];
  tenantId: string;
}) {
  const { capsters, queue, live } = useLiveBoard(initialCapsters, initialQueue, "live-board", tenantId);
  const free = capsters.filter((c) => c.status === "available").length;
  const busy = capsters.filter((c) => c.status === "busy").length;
  const inQueue = Object.values(queue).reduce((n, q) => n + (q.waiting ?? 0) + (q.in_service ?? 0), 0);

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <Badge tone={live === "live" ? "green" : live === "polling" ? "amber" : "zinc"} glow dot pulse>
          <Radio className="size-3" />
          {live === "live" ? "Live realtime" : live === "polling" ? "Live · polling" : "Menghubungkan"}
        </Badge>
        <span className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-400">
          <b className="text-emerald-400">{free}</b> capster kosong · <b className="text-pole-red-hi">{busy}</b> sibuk ·{" "}
          <b className="text-white">{inQueue}</b> orang di antrian
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {branches.map((b) => {
          const q = queue[b.id];
          const waiting = q?.waiting ?? 0;
          const serving = q?.in_service ?? 0;
          const total = waiting + serving;
          const list = capsters.filter((c) => c.branch_id === b.id);
          return (
            <article
              key={b.id}
              className="flex flex-col rounded-3xl border border-line bg-ink-2 p-5"
              data-branch={b.slug}
            >
              <header className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-zinc-500">{b.city}</p>
                  <h3 className="font-display text-4xl uppercase leading-none text-white">{b.name}</h3>
                </div>
                <div
                  className={cn(
                    "min-w-24 rounded-2xl border px-3 py-2 text-center",
                    total > 0
                      ? "border-pole-red bg-pole-red/10 glow-red"
                      : "border-emerald-500/60 bg-emerald-500/10 glow-green",
                  )}
                  aria-live="polite"
                  data-testid={`queue-${b.slug}`}
                >
                  <p
                    className={cn("font-display text-4xl leading-none", total > 0 ? "text-white" : "text-emerald-300")}
                  >
                    {total}
                  </p>
                  <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-300">antrian live</p>
                </div>
              </header>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                {serving} dipotong · {waiting} menunggu
                {q?.upcoming ? ` · +${q.upcoming} booking ≤1 jam` : ""}
              </p>

              <ul className="mt-5 space-y-3">
                {list.map((c) => (
                  <li key={c.id} className="flex items-center gap-3" data-capster={c.slug} data-status={c.status}>
                    <CapsterAvatar name={c.name} photoUrl={c.photo_url} status={c.status} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/capsters/${c.slug}`}
                        className="block truncate font-semibold text-white hover:underline"
                      >
                        {c.name}
                      </Link>
                      <p className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                        sejak {formatTime(c.status_updated_at, b.timezone)} {tzLabel(b.timezone)}
                      </p>
                    </div>
                    <CapsterStatusBadge status={c.status} />
                  </li>
                ))}
              </ul>

              <Link href={`/?b=${b.slug}#booking`} className={buttonClass("outline", "sm", "mt-6 self-start")}>
                Booking di {b.name}
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
