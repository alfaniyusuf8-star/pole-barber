import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { LOOKBOOK_CATEGORIES } from "@/lib/constants";
import type { Branch, Capster, LookbookItem } from "@/lib/types";
import { deleteLookbookItem, saveLookbookItem } from "@/app/actions/admin";
import { AdminFlash, AdminHeader, BackInput, BranchScopeTabs } from "@/components/admin/ui";
import { ImageUploadField } from "@/components/admin/image-upload-field";
import { LookbookPlaceholder } from "@/components/lookbook/lookbook-card";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Card, Skeleton } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Lookbook" };
type SearchParams = Promise<SP>;

export default function AdminLookbookPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <LookbookAdmin searchParams={searchParams} />
    </Suspense>
  );
}

async function LookbookAdmin({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  const back = scope.selected ? `/admin/lookbook?branch=${scope.selected.slug}` : "/admin/lookbook";
  const [itemsRes, capRes] = await Promise.all([
    scope.admin.from("lookbook_items").select("*").in("branch_id", scope.branchIds).order("sort_order"),
    scope.admin.from("capsters").select("id, name, branch_id").in("branch_id", scope.branchIds).order("sort_order"),
  ]);
  const items = (itemsRes.data ?? []) as LookbookItem[];
  const capsters = (capRes.data ?? []) as Pick<Capster, "id" | "name" | "branch_id">[];

  return (
    <div>
      <AdminHeader eyebrow="Galeri" title="Lookbook" />
      <AdminFlash sp={sp} />
      <BranchScopeTabs
        path="/admin/lookbook"
        branches={scope.branches}
        selected={scope.selected}
        isSuper={scope.isSuper}
      />
      <Card className="mb-8 border-dashed">
        <p className="mb-4 font-display text-3xl uppercase leading-none text-white">Tambah foto</p>
        <LookbookForm
          branches={scope.branches}
          capsters={capsters}
          back={back}
          defaultBranch={scope.selected?.id}
          tenantId={scope.tenantId}
        />
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <details key={item.id} className="overflow-hidden rounded-3xl border border-line bg-ink-2">
            <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
              <div className="w-24 shrink-0 overflow-hidden rounded-2xl">
                {item.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image_url} alt="" className="aspect-[4/5] w-full object-cover" />
                ) : (
                  <div className="origin-top-left scale-[0.4] [width:250%]">
                    <LookbookPlaceholder title={item.title} category={item.category} />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-2xl uppercase leading-none text-white">{item.title}</p>
                <p className="font-mono text-xs text-zinc-500">
                  {LOOKBOOK_CATEGORIES[item.category] ?? item.category} ·{" "}
                  {capsters.find((c) => c.id === item.capster_id)?.name ?? "—"}
                </p>
                <div className="mt-2 flex gap-2">
                  {item.is_featured ? <Badge tone="red">Unggulan</Badge> : null}
                  <Badge tone={item.is_published ? "green" : "zinc"}>{item.is_published ? "Tayang" : "Draft"}</Badge>
                </div>
              </div>
            </summary>
            <div className="space-y-4 border-t border-line p-4">
              <LookbookForm
                item={item}
                branches={scope.branches}
                capsters={capsters}
                back={back}
                tenantId={scope.tenantId}
              />
              <form action={deleteLookbookItem}>
                <BackInput value={back} />
                <input type="hidden" name="id" value={item.id} />
                <SubmitButton variant="danger" size="sm" pendingLabel="Menghapus…">
                  Hapus item
                </SubmitButton>
              </form>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

function LookbookForm({
  item,
  branches,
  capsters,
  back,
  defaultBranch,
  tenantId,
}: {
  item?: LookbookItem;
  branches: Branch[];
  capsters: Pick<Capster, "id" | "name" | "branch_id">[];
  back: string;
  defaultBranch?: string;
  tenantId: string;
}) {
  const key = item?.id ?? "new";
  return (
    <form action={saveLookbookItem} className="grid gap-3 sm:grid-cols-2">
      <BackInput value={back} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Judul" htmlFor={`lt-${key}`}>
        <Input id={`lt-${key}`} name="title" defaultValue={item?.title} required />
      </Field>
      <Field label="Kategori" htmlFor={`lc-${key}`}>
        <Input id={`lc-${key}`} name="category" defaultValue={item?.category ?? "fade"} list="lookbook-categories" />
      </Field>
      <datalist id="lookbook-categories">
        {Object.keys(LOOKBOOK_CATEGORIES).map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Field label="Cabang" htmlFor={`lb-${key}`}>
        <Select id={`lb-${key}`} name="branch_id" defaultValue={item?.branch_id ?? defaultBranch ?? branches[0]?.id}>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Capster" htmlFor={`lcap-${key}`}>
        <Select id={`lcap-${key}`} name="capster_id" defaultValue={item?.capster_id ?? ""}>
          <option value="">—</option>
          {capsters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({branches.find((b) => b.id === c.branch_id)?.name})
            </option>
          ))}
        </Select>
      </Field>
      <div className="sm:col-span-2">
        <ImageUploadField name="image_url" defaultValue={item?.image_url} folder={`${tenantId}/lookbook`} />
      </div>
      <Field label="Deskripsi" htmlFor={`ld-${key}`} className="sm:col-span-2">
        <Textarea id={`ld-${key}`} name="description" defaultValue={item?.description} className="min-h-16" />
      </Field>
      <Field label="Urutan" htmlFor={`lo-${key}`}>
        <Input id={`lo-${key}`} name="sort_order" type="number" defaultValue={item?.sort_order ?? 0} />
      </Field>
      <div className="flex flex-col justify-end gap-3">
        <Checkbox name="is_featured" label="Unggulan (tampil duluan)" defaultChecked={item?.is_featured ?? false} />
        <Checkbox name="is_published" label="Tayang" defaultChecked={item?.is_published ?? true} />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton size="sm" pendingLabel="Menyimpan…">
          {item ? "Simpan" : "Tambah ke lookbook"}
        </SubmitButton>
      </div>
    </form>
  );
}
