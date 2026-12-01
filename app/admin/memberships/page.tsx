import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { PAYMENT_METHODS, TIER_ACCENT } from "@/lib/constants";
import { cn, rupiah } from "@/lib/format";
import { formatDateShort } from "@/lib/time";
import type { Membership, MembershipTier } from "@/lib/types";
import { membershipDecision, saveTier } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput, BranchScopeTabs } from "@/components/admin/ui";
import { RealtimeRefresher } from "@/components/admin/realtime-refresher";
import { MembershipStatusBadge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/field";
import { Card, EmptyState, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Membership" };
type SearchParams = Promise<SP>;

type Row = Membership & {
  tier: { name: string; code: string; duration_days: number };
  profile: { full_name: string; email: string | null; phone: string | null; lifetime_points: number } | null;
};

export default function AdminMembershipsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <MembershipsView searchParams={searchParams} />
    </Suspense>
  );
}

async function MembershipsView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const back = scope.selected ? `/admin/memberships?branch=${scope.selected.slug}` : "/admin/memberships";
  const [pendingRes, recentRes, tiersRes] = await Promise.all([
    scope.admin
      .from("memberships")
      .select(
        "*, tier:membership_tiers(name, code, duration_days), profile:profiles!memberships_profile_id_fkey(full_name, email, phone)",
      )
      .in("branch_id", scope.branchIds)
      .eq("status", "pending")
      .order("created_at"),
    scope.admin
      .from("memberships")
      .select(
        "*, tier:membership_tiers(name, code, duration_days), profile:profiles!memberships_profile_id_fkey(full_name, email, phone)",
      )
      .in("branch_id", scope.branchIds)
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20),
    scope.admin.from("membership_tiers").select("*").eq("tenant_id", scope.tenantId).order("sort_order"),
  ]);
  // Poin seumur hidup per toko ada di tenant_members.
  const profileIds = Array.from(
    new Set([...(pendingRes.data ?? []), ...(recentRes.data ?? [])].map((m) => m.profile_id as string)),
  );
  const { data: memberRows } = profileIds.length
    ? await scope.admin
        .from("tenant_members")
        .select("profile_id, lifetime_points")
        .eq("tenant_id", scope.tenantId)
        .in("profile_id", profileIds)
    : { data: [] as { profile_id: string; lifetime_points: number }[] };
  const lifetime = new Map((memberRows ?? []).map((r) => [r.profile_id as string, r.lifetime_points as number]));
  const withPoints = (rows: unknown[] | null) =>
    ((rows ?? []) as Row[]).map((m) => ({
      ...m,
      profile: m.profile ? { ...m.profile, lifetime_points: lifetime.get(m.profile_id) ?? 0 } : null,
    }));
  const pending = withPoints(pendingRes.data);
  const recent = withPoints(recentRes.data);
  const tiers = (tiersRes.data ?? []) as MembershipTier[];
  const branchName = (id: string) => scope.branches.find((b) => b.id === id)?.name ?? "";

  return (
    <div>
      <AdminHeader eyebrow="Konfirmasi manual" title="Membership">
        <RealtimeRefresher tables={["memberships"]} channel="admin-memberships" tenantId={scope.tenantId} />
      </AdminHeader>
      <AdminFlash sp={sp} />
      <BranchScopeTabs
        path="/admin/memberships"
        branches={scope.branches}
        selected={scope.selected}
        isSuper={scope.isSuper}
      />

      <section>
        <h2 className="mb-4 font-display text-4xl uppercase text-white">Menunggu konfirmasi ({pending.length})</h2>
        {pending.length === 0 ? (
          <EmptyState title="Beres">Tidak ada pembayaran membership yang menunggu.</EmptyState>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {pending.map((m) => (
              <Card key={m.id} className="border-amber-500/60 glow-amber">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-4xl uppercase leading-none text-white">{m.tier.name}</p>
                    <p className="mt-1 text-sm text-zinc-300">
                      {m.profile?.full_name} · {m.profile?.email}
                    </p>
                    <p className="font-mono text-xs text-zinc-500">
                      {m.profile?.phone ?? "tanpa HP"} · {m.profile?.lifetime_points ?? 0} poin seumur hidup ·{" "}
                      {branchName(m.branch_id)}
                    </p>
                  </div>
                  <MembershipStatusBadge status={m.status} />
                </div>
                <div className="mt-4 rounded-2xl border border-line bg-ink-3 p-4 font-mono text-sm">
                  <p className="text-2xl font-semibold text-white">{rupiah(m.amount)}</p>
                  <p className="text-zinc-400">
                    {PAYMENT_METHODS[m.payment_method]} · ref: {m.payment_reference ?? "—"} · {m.tier.duration_days}{" "}
                    hari
                  </p>
                  <p className="text-xs text-zinc-500">Diajukan {formatDateShort(m.created_at, "Asia/Jakarta")}</p>
                </div>
                <form action={membershipDecision} className="mt-4 space-y-3">
                  <BackInput value={back} />
                  <input type="hidden" name="membership_id" value={m.id} />
                  <Field label="Catatan" htmlFor={`mn-${m.id}`} hint="opsional">
                    <Input id={`mn-${m.id}`} name="admin_note" placeholder="Mis. transfer BCA diterima 14:05" />
                  </Field>
                  <div className="flex gap-2">
                    <SubmitButton name="decision" value="approve" variant="success" size="sm" pendingLabel="…">
                      Pembayaran diterima — aktifkan
                    </SubmitButton>
                    <SubmitButton name="decision" value="reject" variant="danger" size="sm" pendingLabel="…">
                      Tolak
                    </SubmitButton>
                  </div>
                </form>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="mb-4 font-display text-4xl uppercase text-white">Riwayat terbaru</h2>
        <Card className="p-0 sm:p-0">
          {recent.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">Belum ada.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-semibold text-white">
                      {m.profile?.full_name} · {m.tier.name}
                    </p>
                    <p className="font-mono text-xs text-zinc-500">
                      {rupiah(m.amount)} · {branchName(m.branch_id)}
                      {m.ends_at ? ` · s/d ${formatDateShort(m.ends_at, "Asia/Jakarta")}` : ""}
                    </p>
                  </div>
                  <MembershipStatusBadge status={m.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <section className="mt-12">
        <h2 className="mb-2 font-display text-4xl uppercase text-white">Tier</h2>
        <p className="mb-4 text-sm text-zinc-400">
          Tier naik otomatis saat poin seumur hidup ≥ minimum. Harga 0 = tidak bisa dibeli.{" "}
          {scope.isSuper ? "" : "(Hanya owner toko yang bisa mengubah.)"}
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          {tiers.map((t) => {
            const accent = TIER_ACCENT[t.accent] ?? TIER_ACCENT.zinc;
            return (
              <Card key={t.id} className={cn(accent.ring)}>
                <form action={saveTier} className="grid gap-3 sm:grid-cols-3">
                  <BackInput value={back} />
                  <input type="hidden" name="id" value={t.id} />
                  <Field label="Nama" htmlFor={`tn-${t.id}`}>
                    <Input
                      id={`tn-${t.id}`}
                      name="name"
                      defaultValue={t.name}
                      className={accent.text}
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  <Field label="Min. poin" htmlFor={`tm-${t.id}`}>
                    <Input
                      id={`tm-${t.id}`}
                      name="min_points"
                      inputMode="numeric"
                      defaultValue={t.min_points}
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  <Field label="Harga beli" htmlFor={`tp-${t.id}`}>
                    <Input
                      id={`tp-${t.id}`}
                      name="price"
                      inputMode="numeric"
                      defaultValue={t.price}
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  <Field label="Durasi (hari)" htmlFor={`td-${t.id}`}>
                    <Input
                      id={`td-${t.id}`}
                      name="duration_days"
                      inputMode="numeric"
                      defaultValue={t.duration_days}
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  <Field label="Diskon %" htmlFor={`tdc-${t.id}`}>
                    <Input
                      id={`tdc-${t.id}`}
                      name="discount_percent"
                      inputMode="numeric"
                      defaultValue={t.discount_percent}
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  <Field label="Pengali poin" htmlFor={`tx-${t.id}`}>
                    <Input
                      id={`tx-${t.id}`}
                      name="point_multiplier"
                      inputMode="decimal"
                      defaultValue={String(t.point_multiplier)}
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  <Field label="Benefit (1 per baris)" htmlFor={`tb-${t.id}`} className="sm:col-span-3">
                    <Textarea
                      id={`tb-${t.id}`}
                      name="perks"
                      defaultValue={t.perks.join("\n")}
                      className="min-h-20"
                      disabled={!scope.isSuper}
                    />
                  </Field>
                  {scope.isSuper ? (
                    <div className="flex items-center justify-between gap-3 sm:col-span-3">
                      <Checkbox name="is_active" label="Aktif" defaultChecked={t.is_active} />
                      <SubmitButton size="sm" variant="outline" pendingLabel="…">
                        Simpan tier
                      </SubmitButton>
                    </div>
                  ) : null}
                </form>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
