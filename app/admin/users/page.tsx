import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, spStr, type SP } from "@/lib/admin";
import { formatDateShort } from "@/lib/time";
import type { Profile } from "@/lib/types";
import { setUserRole } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Card, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Pengguna" };
type SearchParams = Promise<SP>;

const ROLE_TONE = { admin: "red", capster: "blue", customer: "zinc" } as const;

export default function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <UsersView searchParams={searchParams} />
    </Suspense>
  );
}

async function UsersView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const q = (spStr(sp, "q") ?? "").trim().slice(0, 60);
  let query = scope.admin
    .from("profiles")
    .select("id, email, full_name, phone, role, branch_id, points_balance, lifetime_points, referral_code, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (q) {
    const safe = q.replace(/[%,()*]/g, " ");
    query = query.or(`email.ilike.%${safe}%,full_name.ilike.%${safe}%,phone.ilike.%${safe}%`);
  }
  if (!scope.isSuper) query = query.or(`role.eq.customer,branch_id.eq.${scope.scopeBranchId}`);
  const { data } = await query;
  const users = (data ?? []) as Profile[];
  const back = `/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`;

  return (
    <div>
      <AdminHeader eyebrow="Akun & role" title="Pengguna" />
      <AdminFlash sp={sp} />
      {!scope.isSuper ? (
        <p className="mb-6 text-sm text-zinc-400">
          Admin cabang bisa melihat pengguna. Perubahan role dilakukan super admin; capster ditautkan dari menu Capster.
        </p>
      ) : (
        <p className="mb-6 text-sm text-zinc-400">
          Admin tanpa cabang = super admin (semua cabang). Admin dengan cabang hanya mengelola cabangnya.
        </p>
      )}
      <form className="mb-6 flex gap-3" action="/admin/users">
        <Input name="q" defaultValue={q} placeholder="Cari email, nama, atau HP" className="max-w-md" />
        <button type="submit" className={buttonClass("outline", "md")}>
          Cari
        </button>
      </form>
      <Card className="p-0 sm:p-0">
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              data-user={u.email ?? ""}
            >
              <div className="min-w-0">
                <p className="font-semibold text-white">
                  {u.full_name || "—"} <span className="font-mono text-xs font-normal text-zinc-500">{u.email}</span>
                </p>
                <p className="font-mono text-xs text-zinc-500">
                  {u.phone ?? "tanpa HP"} · {u.points_balance} poin · ref {u.referral_code} · sejak{" "}
                  {formatDateShort(u.created_at, "Asia/Jakarta")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={ROLE_TONE[u.role]}>
                  {u.role}
                  {u.branch_id
                    ? ` · ${scope.branches.find((b) => b.id === u.branch_id)?.name ?? "cabang lain"}`
                    : u.role === "admin"
                      ? " · super"
                      : ""}
                </Badge>
                {scope.isSuper && u.id !== scope.profile.id ? (
                  <form action={setUserRole} className="flex flex-wrap items-center gap-2">
                    <BackInput value={back} />
                    <input type="hidden" name="user_id" value={u.id} />
                    <Select name="role" defaultValue={u.role} className="w-36 py-2" aria-label="Role">
                      <option value="customer">customer</option>
                      <option value="capster">capster</option>
                      <option value="admin">admin</option>
                    </Select>
                    <Select name="branch_id" defaultValue={u.branch_id ?? ""} className="w-44 py-2" aria-label="Cabang">
                      <option value="">Tanpa cabang</option>
                      {scope.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                    <SubmitButton size="sm" variant="outline" pendingLabel="…">
                      Ubah
                    </SubmitButton>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
