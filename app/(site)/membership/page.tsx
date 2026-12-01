import type { Metadata } from "next";
import { Suspense } from "react";
import { getSessionProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getBranches, getTiers } from "@/lib/data/public";
import { requestOrigin } from "@/lib/origin";
import { PAYMENT_METHODS } from "@/lib/constants";
import { getCurrentTenant } from "@/lib/tenant";
import { rupiah } from "@/lib/format";
import { formatDateShort } from "@/lib/time";
import type { Loyalty, Membership, MyStamps } from "@/lib/types";
import { StampCard } from "@/components/account/stamp-card";
import { cancelMembershipRequestAction } from "@/app/actions/customer";
import { LoyaltyCard } from "@/components/account/loyalty-card";
import { MembershipForm } from "@/components/account/membership-form";
import { MembershipSection } from "@/components/landing/sections";
import { MembershipStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Display, Eyebrow, FormAlert, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = {
  title: "Membership",
  description: "Kumpulkan stamp atau poin setiap potong, tukarkan dengan hadiah dan diskon.",
};

export default function MembershipPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      <Eyebrow className="text-pole-red-hi">Program loyalitas</Eyebrow>
      <Display as="h1" className="mb-4 mt-3 text-[clamp(3.5rem,9vw,8rem)] text-white">
        Langganan rapi.
      </Display>
      <p className="mb-12 max-w-2xl text-zinc-400">
        Setiap potong tercatat otomatis di akunmu — kumpulkan stamp atau poin, lalu tukarkan dengan hadiah dan diskon.
      </p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <MembershipSection />
      </Suspense>
      <div className="mt-16">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <MyMembership />
        </Suspense>
      </div>
    </div>
  );
}

async function MyMembership() {
  const profile = await getSessionProfile();
  if (!profile) {
    return (
      <Card className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-display text-4xl uppercase leading-none text-white">Masuk untuk aktifkan membership</p>
        <ButtonLink href="/login?next=/membership">Masuk</ButtonLink>
      </Card>
    );
  }
  const supabase = await createClient();
  const tenant = await getCurrentTenant();
  if (!tenant.loyalty_points_enabled) {
    const { data: stamps } = await supabase.rpc("get_my_stamps", { p_tenant_id: tenant.id });
    return stamps && (stamps as MyStamps).enabled ? <StampCard stamps={stamps as MyStamps} /> : null;
  }
  const [{ data: loyalty }, { data: memberships }, tiers, branches, origin] = await Promise.all([
    supabase.rpc("get_my_loyalty", { p_tenant_id: tenant.id }),
    supabase
      .from("memberships")
      .select("*, tier:membership_tiers(name, code), branch:branches(name)")
      .eq("tenant_id", tenant.id)
      .eq("profile_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(10),
    getTiers(),
    getBranches(),
    requestOrigin(),
  ]);
  const list = (memberships ?? []) as (Membership & {
    tier: { name: string; code: string };
    branch: { name: string };
  })[];
  const pending = list.find((m) => m.status === "pending");

  return (
    <div className="space-y-8">
      {loyalty ? (
        <LoyaltyCard
          loyalty={loyalty as Loyalty}
          tiers={tiers}
          referralLink={`${origin}/register?ref=${(loyalty as Loyalty).referral_code}`}
        />
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <Display as="h2" className="mb-5 text-4xl text-white">
            Aktifkan membership
          </Display>
          {pending ? (
            <div className="space-y-4" data-testid="membership-pending">
              <FormAlert tone="success">
                Permintaan <b>{pending.tier.name}</b> ({rupiah(pending.amount)}) terkirim dan menunggu konfirmasi admin{" "}
                {pending.branch.name}. Tier aktif otomatis begitu pembayaran dikonfirmasi.
              </FormAlert>
              <ul className="space-y-1 text-sm text-zinc-400">
                {tenant.payment_instructions.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
              <p className="text-xs text-zinc-500">Ingin ganti tier? Batalkan permintaan di kolom riwayat.</p>
            </div>
          ) : (
            <MembershipForm tiers={tiers} branches={branches} paymentInstructions={tenant.payment_instructions} />
          )}
        </Card>
        <Card>
          <Display as="h2" className="mb-5 text-4xl text-white">
            Riwayat
          </Display>
          {list.length === 0 ? (
            <p className="text-sm text-zinc-500">Belum ada permintaan membership.</p>
          ) : (
            <ul className="space-y-3">
              {list.map((m) => (
                <li key={m.id} className="rounded-2xl border border-line bg-ink-3 p-4" data-testid="membership-row">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-display text-2xl uppercase leading-none text-white">{m.tier.name}</p>
                    <MembershipStatusBadge status={m.status} />
                  </div>
                  <p className="mt-2 font-mono text-xs text-zinc-400">
                    {rupiah(m.amount)} · {PAYMENT_METHODS[m.payment_method]} · {m.branch.name}
                  </p>
                  {m.status === "active" && m.ends_at ? (
                    <p className="mt-1 text-xs text-emerald-400">
                      Aktif {m.starts_at ? formatDateShort(m.starts_at, "Asia/Jakarta") : ""} –{" "}
                      {formatDateShort(m.ends_at, "Asia/Jakarta")}
                    </p>
                  ) : null}
                  {m.admin_note ? <p className="mt-1 text-xs text-zinc-500">Catatan admin: {m.admin_note}</p> : null}
                  {m.status === "pending" ? (
                    <form action={cancelMembershipRequestAction} className="mt-3">
                      <input type="hidden" name="membership_id" value={m.id} />
                      <SubmitButton variant="danger" size="sm" pendingLabel="…">
                        Batalkan permintaan
                      </SubmitButton>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
