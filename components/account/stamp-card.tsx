import { Ticket } from "lucide-react";
import { cn, rupiah } from "@/lib/format";
import { formatDateShort } from "@/lib/time";
import type { MyStamps } from "@/lib/types";

/** Kartu stamp digital: lingkaran terisi + voucher hadiah yang siap dipakai. */
export function StampCard({ stamps }: { stamps: MyStamps }) {
  const filled = Math.min(stamps.count, stamps.goal);
  return (
    <section className="rounded-3xl border border-pole-red/50 bg-ink-2 p-5 glow-red sm:p-6" data-testid="stamp-card">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-pole-red-hi">Kartu stamp</p>
          <p className="mt-1 font-display text-4xl uppercase leading-none text-white">
            <span data-testid="stamp-count">{filled}</span>/{stamps.goal} stamp
          </p>
        </div>
        <p className="max-w-xs text-sm text-zinc-400">
          Kumpulkan {stamps.goal} stamp → <b className="text-white">{stamps.reward_label}</b>. 1 stamp tiap selesai
          potong.
        </p>
      </div>
      <ol className="mt-5 flex flex-wrap gap-2" aria-label={`${filled} dari ${stamps.goal} stamp`}>
        {Array.from({ length: stamps.goal }, (_, i) => (
          <li
            key={i}
            className={cn(
              "grid size-11 place-items-center rounded-full border-2 font-display text-lg",
              i < filled
                ? "border-pole-red bg-pole-red text-white glow-red"
                : "border-dashed border-white/25 text-zinc-600",
            )}
          >
            {i + 1}
          </li>
        ))}
      </ol>
      {stamps.vouchers.length > 0 ? (
        <ul className="mt-5 space-y-2" data-testid="voucher-list">
          {stamps.vouchers.map((v) => (
            <li
              key={v.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-3 text-emerald-300"
            >
              <Ticket className="size-5" />
              <span className="font-semibold text-white">{v.label}</span>
              <span className="font-mono text-xs">
                {v.percent}%{v.max_amount ? ` (maks ${rupiah(v.max_amount)})` : ""}
                {v.expires_at ? ` · berlaku s.d. ${formatDateShort(v.expires_at, "Asia/Jakarta")}` : ""}
              </span>
              <span className="ml-auto text-xs text-emerald-400">Pakai saat booking / tunjukkan ke capster</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
