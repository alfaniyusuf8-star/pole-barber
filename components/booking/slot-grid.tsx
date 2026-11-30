"use client";

import { cn } from "@/lib/format";
import type { Slot } from "@/lib/slots";

export function SlotGrid({
  slots,
  selected,
  onSelect,
  loading,
}: {
  slots: Slot[];
  selected: string | null;
  onSelect: (time: string) => void;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-busy>
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
        ))}
      </div>
    );
  }
  if (slots.length === 0) {
    return <p className="text-sm text-zinc-400">Tidak ada slot di tanggal ini.</p>;
  }
  return (
    <div role="radiogroup" aria-label="Pilih jam" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      {slots.map((slot) => {
        const isSelected = slot.time === selected && slot.state === "available";
        const disabled = slot.state !== "available";
        return (
          <button
            key={slot.time}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={`${slot.time} ${slot.state === "available" ? "tersedia" : slot.state === "full" ? "penuh" : "lewat"}`}
            disabled={disabled}
            onClick={() => onSelect(slot.time)}
            data-state={slot.state}
            className={cn(
              "flex h-14 flex-col items-center justify-center rounded-xl border font-mono text-sm font-semibold transition",
              slot.state === "available" &&
                !isSelected &&
                "border-white/20 bg-ink-3 text-white hover:border-pole-blue hover:text-pole-blue-hi",
              isSelected && "border-pole-blue bg-pole-blue text-white glow-blue",
              slot.state === "full" && "cursor-not-allowed border-pole-red/45 bg-pole-red/10 text-pole-red-hi",
              slot.state === "past" && "cursor-not-allowed border-white/10 bg-transparent text-zinc-500",
            )}
          >
            <span className={cn(slot.state === "full" && "line-through decoration-2")}>{slot.time}</span>
            <span className="mt-0.5 text-[9px] uppercase tracking-[0.18em] opacity-80">
              {slot.state === "available"
                ? isSelected
                  ? "dipilih"
                  : "tersedia"
                : slot.state === "full"
                  ? "penuh"
                  : "lewat"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function SlotLegend() {
  return (
    <div className="flex flex-wrap gap-4 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded border border-white/30 bg-ink-3" /> Tersedia
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded border border-pole-blue bg-pole-blue glow-blue" /> Dipilih
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded border border-pole-red/40 bg-pole-red/10" /> Penuh
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded border border-white/5" /> Lewat
      </span>
    </div>
  );
}
