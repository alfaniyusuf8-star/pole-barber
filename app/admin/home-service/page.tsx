import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, spStr, type SP } from "@/lib/admin";
import { HOME_SERVICE_STATUS } from "@/lib/constants";
import { rupiah, waLink } from "@/lib/format";
import { dateInTz, formatDateShort, formatTime, timeInTz, tzLabel } from "@/lib/time";
import type { Capster, HomeServiceRequest, HomeServiceStatus } from "@/lib/types";
import { homeServiceOp } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput, BranchScopeTabs } from "@/components/admin/ui";
import { RealtimeRefresher } from "@/components/admin/realtime-refresher";
import { Badge, HomeServiceStatusBadge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Home service" };
type SearchParams = Promise<SP>;

type Row = HomeServiceRequest & {
  service: { name: string };
  capster: { name: string } | null;
  customer: { full_name: string; email: string | null } | null;
};

export default function AdminHomeServicePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <HomeServiceView searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeServiceView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const tab = spStr(sp, "tab") === "done" ? "done" : "open";
  const open: HomeServiceStatus[] = ["requested", "confirmed", "assigned", "on_the_way"];
  const [reqRes, capRes] = await Promise.all([
    scope.admin
      .from("home_service_requests")
      .select("*, service:services(name), capster:capsters(name), customer:profiles(full_name, email)")
      .in("branch_id", scope.branchIds)
      .in("status", tab === "open" ? open : ["completed", "cancelled"])
      .order(tab === "open" ? "preferred_at" : "created_at", { ascending: tab === "open" })
      .limit(100),
    scope.admin
      .from("capsters")
      .select("id, name, branch_id, accepts_home_service")
      .in("branch_id", scope.branchIds)
      .eq("is_active", true),
  ]);
  const rows = (reqRes.data ?? []) as Row[];
  const capsters = (capRes.data ?? []) as Pick<Capster, "id" | "name" | "branch_id" | "accepts_home_service">[];
  const branchOf = (id: string) => scope.branches.find((b) => b.id === id);
  const base = `/admin/home-service?tab=${tab}${scope.selected ? `&branch=${scope.selected.slug}` : ""}`;

  return (
    <div>
      <AdminHeader eyebrow="Layanan ke rumah" title="Home service">
        <RealtimeRefresher tables={["home_service_requests"]} channel="admin-hs" tenantId={scope.tenantId} />
      </AdminHeader>
      <AdminFlash sp={sp} />
      <BranchScopeTabs
        path="/admin/home-service"
        branches={scope.branches}
        selected={scope.selected}
        isSuper={scope.isSuper}
        extra={{ tab }}
      />
      <div className="mb-6 flex gap-2">
        {(["open", "done"] as const).map((t) => (
          <a
            key={t}
            href={`/admin/home-service?tab=${t}${scope.selected ? `&branch=${scope.selected.slug}` : ""}`}
            className={`rounded-full border px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] ${
              tab === t ? "border-pole-red bg-pole-red text-white glow-red" : "border-white/20 text-zinc-300"
            }`}
          >
            {t === "open" ? "Berjalan" : "Selesai / batal"}
          </a>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="Tidak ada request">
          {tab === "open" ? "Belum ada request yang perlu diproses." : "Belum ada riwayat."}
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => {
            const branch = branchOf(r.branch_id);
            const tz = branch?.timezone ?? "Asia/Jakarta";
            const when = r.scheduled_at ?? r.preferred_at;
            const finalState = r.status === "completed" || r.status === "cancelled";
            const branchCapsters = capsters.filter((c) => c.branch_id === r.branch_id);
            return (
              <article key={r.id} className="rounded-3xl border border-line bg-ink-2 p-5" data-hs={r.request_code}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs text-zinc-500">
                      {r.request_code} · {branch?.name} · diajukan {formatDateShort(r.created_at, tz)}
                    </p>
                    <p className="font-display text-4xl uppercase leading-none text-white">
                      {r.service.name} × {r.people_count}
                    </p>
                    <p className="mt-1 font-mono text-lg text-white">
                      {formatDateShort(when, tz)} · {formatTime(when, tz)} {tzLabel(tz)}
                      {r.scheduled_at ? "" : <span className="ml-2 text-xs text-amber-400">(permintaan customer)</span>}
                    </p>
                    <p className="mt-2 text-sm text-zinc-300">
                      {r.contact_name} ·{" "}
                      {waLink(r.contact_phone) ? (
                        <a
                          className="text-pole-blue-hi hover:underline"
                          href={waLink(r.contact_phone)!}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {r.contact_phone}
                        </a>
                      ) : (
                        r.contact_phone
                      )}{" "}
                      · akun {r.customer?.email ?? "—"}
                    </p>
                    <p className="text-sm text-zinc-400">
                      {r.address}
                      {r.address_note ? ` — ${r.address_note}` : ""}
                    </p>
                    {r.customer_note ? <p className="mt-1 text-sm text-amber-300">“{r.customer_note}”</p> : null}
                  </div>
                  <div className="space-y-2 text-right">
                    <HomeServiceStatusBadge status={r.status} />
                    <p className="font-display text-4xl leading-none text-white">{rupiah(r.total_price)}</p>
                    <p className="font-mono text-xs text-zinc-500">
                      {rupiah(r.unit_price)} × {r.people_count} + transport {rupiah(r.travel_fee)}
                    </p>
                    {r.capster ? <Badge tone="blue">Capster: {r.capster.name}</Badge> : null}
                    {r.points_awarded ? <Badge tone="green">+{r.points_awarded} poin</Badge> : null}
                  </div>
                </div>

                {!finalState ? (
                  <form action={homeServiceOp} className="mt-5 grid gap-3 border-t border-line pt-5 md:grid-cols-6">
                    <BackInput value={base} />
                    <input type="hidden" name="request_id" value={r.id} />
                    <input type="hidden" name="timezone" value={tz} />
                    <Field label="Tanggal" htmlFor={`d-${r.id}`}>
                      <Input id={`d-${r.id}`} name="date" type="date" defaultValue={dateInTz(new Date(when), tz)} />
                    </Field>
                    <Field label={`Jam ${tzLabel(tz)}`} htmlFor={`t-${r.id}`}>
                      <Input
                        id={`t-${r.id}`}
                        name="time"
                        type="time"
                        step={1800}
                        defaultValue={timeInTz(new Date(when), tz)}
                      />
                    </Field>
                    <Field label="Capster" htmlFor={`c-${r.id}`}>
                      <Select id={`c-${r.id}`} name="capster_id" defaultValue={r.assigned_capster_id ?? ""}>
                        <option value="">—</option>
                        {branchCapsters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.accepts_home_service ? " ★" : ""}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Total final" htmlFor={`p-${r.id}`}>
                      <Input id={`p-${r.id}`} name="total_price" inputMode="numeric" defaultValue={r.total_price} />
                    </Field>
                    <Field label="Catatan admin" htmlFor={`n-${r.id}`} className="md:col-span-2">
                      <Input id={`n-${r.id}`} name="admin_note" defaultValue={r.admin_note ?? ""} />
                    </Field>
                    <div className="flex flex-wrap gap-2 md:col-span-6">
                      {r.status === "requested" ? (
                        <SubmitButton name="op" value="confirm" variant="blue" size="sm" pendingLabel="…">
                          Konfirmasi
                        </SubmitButton>
                      ) : null}
                      <SubmitButton name="op" value="assign" variant="primary" size="sm" pendingLabel="…">
                        {r.assigned_capster_id ? "Ganti capster / jadwal" : "Assign capster"}
                      </SubmitButton>
                      {r.status === "assigned" ? (
                        <SubmitButton name="op" value="on_the_way" variant="outline" size="sm" pendingLabel="…">
                          Tandai OTW
                        </SubmitButton>
                      ) : null}
                      {r.status !== "requested" ? (
                        <SubmitButton name="op" value="complete" variant="success" size="sm" pendingLabel="…">
                          Selesai
                        </SubmitButton>
                      ) : null}
                      <SubmitButton name="op" value="cancel" variant="danger" size="sm" pendingLabel="…">
                        Batalkan
                      </SubmitButton>
                    </div>
                  </form>
                ) : r.admin_note ? (
                  <p className="mt-3 text-xs text-zinc-500">Catatan admin: {r.admin_note}</p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-600">
        ★ capster yang menerima home service · status:{" "}
        {Object.values(HOME_SERVICE_STATUS)
          .map((s) => s.label)
          .join(" → ")}
      </p>
    </div>
  );
}
