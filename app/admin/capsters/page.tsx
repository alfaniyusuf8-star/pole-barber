import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { CAPSTER_STATUS } from "@/lib/constants";
import type { Branch, Capster, CapsterStatus } from "@/lib/types";
import { adminSetCapsterStatus, linkCapsterAccount, saveCapster, unlinkCapsterAccount } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput, BranchScopeTabs } from "@/components/admin/ui";
import { ImageUploadField } from "@/components/admin/image-upload-field";
import { CreateCapsterAccountForm, ResetCapsterPasswordForm } from "@/components/admin/capster-account-forms";
import { Badge, CapsterStatusBadge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Card, CapsterAvatar, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Capster" };
type SearchParams = Promise<SP>;

export default function AdminCapstersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <CapstersView searchParams={searchParams} />
    </Suspense>
  );
}

type CapsterRow = Capster & { profile: { email: string | null; full_name: string } | null };

async function CapstersView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const { data } = await scope.admin
    .from("capsters")
    .select("*, profile:profiles(email, full_name)")
    .in("branch_id", scope.branchIds)
    .order("sort_order");
  const linkedIds = (data ?? []).map((c) => c.profile_id as string | null).filter((v): v is string => Boolean(v));
  const { data: managedRows } = linkedIds.length
    ? await scope.admin
        .from("tenant_members")
        .select("profile_id")
        .eq("tenant_id", scope.tenantId)
        .eq("account_managed", true)
        .in("profile_id", linkedIds)
    : { data: [] as { profile_id: string }[] };
  const managed = new Set((managedRows ?? []).map((r) => r.profile_id as string));
  const capsters = (data ?? []) as CapsterRow[];
  const back = scope.selected ? `/admin/capsters?branch=${scope.selected.slug}` : "/admin/capsters";

  return (
    <div>
      <AdminHeader eyebrow="Tim" title="Capster" />
      <AdminFlash sp={sp} />
      <BranchScopeTabs
        path="/admin/capsters"
        branches={scope.branches}
        selected={scope.selected}
        isSuper={scope.isSuper}
      />
      <div className="space-y-4">
        {capsters.map((c) => (
          <details key={c.id} className="rounded-3xl border border-line bg-ink-2">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-4 p-5 [&::-webkit-details-marker]:hidden">
              <div className="flex items-center gap-4">
                <CapsterAvatar name={c.name} photoUrl={c.photo_url} status={c.status} />
                <div>
                  <p className="font-display text-3xl uppercase leading-none text-white">{c.name}</p>
                  <p className="font-mono text-xs text-zinc-500">
                    {scope.branches.find((b) => b.id === c.branch_id)?.name} · /{c.slug} ·{" "}
                    {c.profile ? `akun: ${c.profile.email}` : "belum ada akun login"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <CapsterStatusBadge status={c.status} />
                {!c.is_active ? <Badge tone="zinc">Nonaktif</Badge> : null}
              </div>
            </summary>
            <div className="grid gap-6 border-t border-line p-5 xl:grid-cols-[1.4fr_1fr]">
              <CapsterForm capster={c} branches={scope.branches} back={back} tenantId={scope.tenantId} />
              <div className="space-y-5">
                <div>
                  <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                    Override status kursi
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(CAPSTER_STATUS) as CapsterStatus[]).map((s) => (
                      <form key={s} action={adminSetCapsterStatus}>
                        <BackInput value={back} />
                        <input type="hidden" name="capster_id" value={c.id} />
                        <input type="hidden" name="status" value={s} />
                        <SubmitButton size="sm" variant={c.status === s ? "blue" : "outline"} pendingLabel="…">
                          {CAPSTER_STATUS[s].label}
                        </SubmitButton>
                      </form>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-line bg-ink-3 p-4">
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Akun login capster</p>
                  {c.profile ? (
                    <div className="mt-3 space-y-3">
                      <p className="text-sm text-zinc-300">
                        Tertaut ke <b className="text-white">{c.profile.email}</b> ({c.profile.full_name}). Login akun
                        ini langsung masuk ke konsol capster.
                      </p>
                      {c.profile_id && managed.has(c.profile_id) ? (
                        <ResetCapsterPasswordForm capsterId={c.id} />
                      ) : (
                        <p className="text-xs text-zinc-500">
                          Akun didaftarkan sendiri oleh capster — password hanya bisa diganti pemiliknya.
                        </p>
                      )}
                      <form action={unlinkCapsterAccount}>
                        <BackInput value={back} />
                        <input type="hidden" name="capster_id" value={c.id} />
                        <SubmitButton variant="danger" size="sm" pendingLabel="…">
                          Lepas akun
                        </SubmitButton>
                      </form>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-5">
                      <div className="space-y-2">
                        <p className="text-sm text-zinc-300">
                          <b className="text-white">Buat akun baru</b> — isi email capster, password sementara dibuat
                          otomatis dan langsung bisa dipakai login.
                        </p>
                        <CreateCapsterAccountForm capsterId={c.id} />
                      </div>
                      <form action={linkCapsterAccount} className="space-y-3 border-t border-line pt-4">
                        <BackInput value={back} />
                        <input type="hidden" name="capster_id" value={c.id} />
                        <p className="text-sm text-zinc-400">
                          Atau <b className="text-zinc-200">tautkan akun yang sudah ada</b> (capster sudah daftar
                          sendiri).
                        </p>
                        <Field label="Email akun" htmlFor={`le-${c.id}`}>
                          <Input id={`le-${c.id}`} name="email" type="email" required placeholder="capster@email.com" />
                        </Field>
                        <SubmitButton variant="blue" size="sm" pendingLabel="Menautkan…">
                          Tautkan akun
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </details>
        ))}
      </div>
      <Card className="mt-6 border-dashed">
        <p className="mb-4 font-display text-3xl uppercase leading-none text-white">Tambah capster</p>
        <CapsterForm
          branches={scope.branches}
          back={back}
          defaultBranch={scope.selected?.id}
          tenantId={scope.tenantId}
        />
      </Card>
    </div>
  );
}

function CapsterForm({
  capster,
  branches,
  back,
  defaultBranch,
  tenantId,
}: {
  capster?: Capster;
  branches: Branch[];
  back: string;
  defaultBranch?: string;
  tenantId: string;
}) {
  const c = capster;
  const key = c?.id ?? "new";
  return (
    <form action={saveCapster} className="grid gap-3 sm:grid-cols-2">
      <BackInput value={back} />
      {c ? <input type="hidden" name="id" value={c.id} /> : null}
      <Field label="Nama" htmlFor={`cn-${key}`}>
        <Input id={`cn-${key}`} name="name" defaultValue={c?.name} required />
      </Field>
      <Field label="Slug profil" htmlFor={`cs-${key}`} hint="otomatis">
        <Input id={`cs-${key}`} name="slug" defaultValue={c?.slug} className="font-mono" />
      </Field>
      <Field label="Cabang" htmlFor={`cb-${key}`}>
        <Select id={`cb-${key}`} name="branch_id" defaultValue={c?.branch_id ?? defaultBranch ?? branches[0]?.id}>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Pengalaman (tahun)" htmlFor={`cy-${key}`}>
        <Input id={`cy-${key}`} name="years_experience" type="number" min={0} defaultValue={c?.years_experience ?? 0} />
      </Field>
      <Field label="Spesialisasi" htmlFor={`csp-${key}`} hint="pisahkan koma" className="sm:col-span-2">
        <Input
          id={`csp-${key}`}
          name="specialties"
          defaultValue={c?.specialties.join(", ")}
          placeholder="Skin Fade, Taper, Beard"
        />
      </Field>
      <Field label="Bio" htmlFor={`cbio-${key}`} className="sm:col-span-2">
        <Textarea id={`cbio-${key}`} name="bio" defaultValue={c?.bio} className="min-h-20" />
      </Field>
      <div className="sm:col-span-2">
        <ImageUploadField name="photo_url" defaultValue={c?.photo_url} folder={`${tenantId}/capsters`} />
      </div>
      <Field label="Instagram" htmlFor={`ci-${key}`}>
        <Input id={`ci-${key}`} name="instagram" defaultValue={c?.instagram ?? ""} placeholder="username" />
      </Field>
      <Field label="Urutan" htmlFor={`co-${key}`}>
        <Input id={`co-${key}`} name="sort_order" type="number" defaultValue={c?.sort_order ?? 0} />
      </Field>
      <div className="flex flex-wrap gap-6 sm:col-span-2">
        <Checkbox
          name="accepts_home_service"
          label="Terima home service"
          defaultChecked={c?.accepts_home_service ?? false}
        />
        <Checkbox name="is_active" label="Aktif" defaultChecked={c?.is_active ?? true} />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton size="sm" pendingLabel="Menyimpan…">
          {c ? "Simpan capster" : "Tambah capster"}
        </SubmitButton>
      </div>
    </form>
  );
}
