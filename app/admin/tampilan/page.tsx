import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminScope, type SP } from "@/lib/admin";
import { discardSiteDraftAction } from "@/app/actions/site";
import { parseSite } from "@/lib/site";
import { PLANS, subscriptionState } from "@/lib/plans";
import { tenantUrl } from "@/lib/tenant-host";
import { AdminFlash, AdminHeader } from "@/components/admin/ui";
import { SiteEditor } from "@/components/admin/site-editor";
import { Skeleton } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Tampilan website" };
type SearchParams = Promise<SP>;

export default function SiteAppearancePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem]" />}>
      <EditorView searchParams={searchParams} />
    </Suspense>
  );
}

async function EditorView({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const scope = await getAdminScope(sp);
  if (!scope.isSuper) {
    return (
      <div className="max-w-3xl">
        <AdminHeader eyebrow="Website" title="Tampilan website" />
        <p className="text-sm text-zinc-400">Hanya owner toko yang bisa mengubah tampilan website.</p>
      </div>
    );
  }
  const [{ data: row }, { data: tenant }] = await Promise.all([
    scope.admin
      .from("site_settings")
      .select("draft, published, published_at")
      .eq("tenant_id", scope.tenantId)
      .maybeSingle(),
    scope.admin
      .from("tenants")
      .select("slug, status, plan, trial_ends_at, paid_until")
      .eq("id", scope.tenantId)
      .single(),
  ]);
  const draft = parseSite(row?.draft);
  const dirty = row ? JSON.stringify(parseSite(row.published)) !== JSON.stringify(draft) : false;
  const badgeAllowed = tenant ? PLANS[subscriptionState(tenant).plan].customDomain : false;
  const siteUrl = tenant ? tenantUrl(tenant.slug as string, process.env.NEXT_PUBLIC_ROOT_DOMAIN) : "/";

  return (
    <div className="max-w-6xl">
      <AdminHeader eyebrow="Website" title="Tampilan website">
        {dirty ? (
          <form action={discardSiteDraftAction}>
            <button type="submit" className={buttonClass("ghost", "sm")}>
              Buang perubahan draft
            </button>
          </form>
        ) : null}
      </AdminHeader>
      <AdminFlash sp={sp} />
      {dirty ? (
        <p className="mb-4 rounded-2xl border border-amber-500/45 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          Ada perubahan draft yang belum diterbitkan.
        </p>
      ) : null}
      <SiteEditor
        initial={draft}
        folder={scope.tenantId}
        badgeAllowed={badgeAllowed}
        publishedAt={(row?.published_at as string | null) ?? null}
        siteUrl={siteUrl}
      />
    </div>
  );
}
