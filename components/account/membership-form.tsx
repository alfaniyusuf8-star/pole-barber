"use client";

import { useActionState, useState } from "react";
import { requestMembershipAction, type FormState } from "@/app/actions/customer";
import { Field, Input, Select } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";
import { PAYMENT_METHODS, TIER_ACCENT } from "@/lib/constants";
import { cn, rupiah } from "@/lib/format";
import type { Branch, MembershipTier } from "@/lib/types";

export function MembershipForm({
  tiers,
  branches,
  paymentInstructions,
}: {
  tiers: MembershipTier[];
  branches: Branch[];
  paymentInstructions: string[];
}) {
  const [state, action] = useActionState<FormState, FormData>(requestMembershipAction, null);
  const paid = tiers.filter((t) => t.price > 0);
  const [tierId, setTierId] = useState(paid.find((t) => t.code === "gold")?.id ?? paid[0]?.id ?? "");
  const tier = paid.find((t) => t.id === tierId);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">{state.success}</FormAlert>
        <ul className="space-y-1 text-sm text-zinc-400">
          {paymentInstructions.map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <div role="radiogroup" aria-label="Pilih tier" className="grid gap-3 sm:grid-cols-3">
        {paid.map((t) => {
          const accent = TIER_ACCENT[t.accent] ?? TIER_ACCENT.zinc;
          const active = t.id === tierId;
          return (
            <label
              key={t.id}
              className={cn(
                "cursor-pointer rounded-2xl border bg-ink-3 p-4 transition",
                active ? cn(accent.ring, accent.glow) : "border-line hover:border-white/40",
              )}
            >
              <input
                type="radio"
                name="tier_id"
                value={t.id}
                checked={active}
                onChange={() => setTierId(t.id)}
                className="sr-only"
              />
              <span className={cn("block font-display text-3xl uppercase leading-none", accent.text)}>{t.name}</span>
              <span className="mt-1 block font-mono text-sm text-white">{rupiah(t.price)}</span>
              <span className="block text-xs text-zinc-500">
                {t.duration_days} hari · diskon {t.discount_percent}% · x{t.point_multiplier}
              </span>
            </label>
          );
        })}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Cabang konfirmasi" htmlFor="branch_id">
          <Select id="branch_id" name="branch_id" required defaultValue={branches[0]?.id}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {b.city}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Metode bayar" htmlFor="payment_method">
          <Select id="payment_method" name="payment_method" defaultValue="transfer">
            {Object.entries(PAYMENT_METHODS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Referensi pembayaran" htmlFor="payment_reference" hint="opsional — nama pengirim / 4 digit akhir">
        <Input
          id="payment_reference"
          name="payment_reference"
          maxLength={120}
          placeholder="Mis. BCA a.n. Raka · 0921"
        />
      </Field>
      <div className="rounded-2xl border border-line bg-ink-3 p-4 text-sm text-zinc-400">
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Cara bayar (manual)</p>
        <ul className="space-y-1">
          {paymentInstructions.map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-zinc-500">
          Pembayaran online (Midtrans) menyusul. Untuk sekarang admin cabang mengonfirmasi manual.
        </p>
      </div>
      <SubmitButton size="lg" className="w-full sm:w-auto" pendingLabel="Mengirim…">
        Ajukan {tier ? `${tier.name} · ${rupiah(tier.price)}` : "membership"}
      </SubmitButton>
    </form>
  );
}
