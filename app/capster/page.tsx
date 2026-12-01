import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateInTz, dayRangeUtc } from "@/lib/time";
import type { Branch, Capster, CatalogItem } from "@/lib/types";
import { CapsterConsole } from "@/components/capster/capster-console";
import { HOME_JOB_SELECT, QUEUE_SELECT, type HomeJob, type QueueItem } from "@/lib/queue";
import { Card, Display, Skeleton } from "@/components/ui/misc";

export default function CapsterPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-24" />
          <Skeleton className="h-20" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      <ConsoleLoader />
    </Suspense>
  );
}

async function ConsoleLoader() {
  const profile = await requireRole(["capster"], "/capster");
  const supabase = await createClient();
  const { data: capsterRow } = await supabase
    .from("capsters")
    .select("*, branch:branches(*)")
    .eq("tenant_id", profile.tenant_id)
    .eq("profile_id", profile.id)
    .maybeSingle();

  if (!capsterRow) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <Display as="h1" className="text-5xl text-white">
          Akun belum ditautkan
        </Display>
        <p className="mt-3 text-zinc-400">
          Akun <b className="text-white">{profile.email}</b> sudah ber-role capster, tapi belum ditautkan ke data
          capster mana pun. Minta admin membuka <b>Admin → Capster</b> lalu pilih “Tautkan akun”.
        </p>
      </Card>
    );
  }

  const { branch, ...capster } = capsterRow as Capster & { branch: Branch };
  const today = dateInTz(new Date(), branch.timezone);
  const { start, end } = dayRangeUtc(today, branch.timezone);
  const [bookings, services, homeJobs] = await Promise.all([
    supabase
      .from("bookings")
      .select(QUEUE_SELECT)
      .eq("branch_id", branch.id)
      .gte("scheduled_at", start.toISOString())
      .lt("scheduled_at", end.toISOString())
      .order("scheduled_at"),
    supabase.from("branch_service_catalog").select("*").eq("branch_id", branch.id).order("sort_order"),
    supabase
      .from("home_service_requests")
      .select(HOME_JOB_SELECT)
      .eq("assigned_capster_id", capster.id)
      .in("status", ["assigned", "on_the_way"])
      .order("scheduled_at"),
  ]);

  return (
    <CapsterConsole
      capster={capster as Capster}
      branch={branch}
      services={(services.data ?? []) as CatalogItem[]}
      initialBookings={(bookings.data ?? []) as unknown as QueueItem[]}
      initialHomeJobs={(homeJobs.data ?? []) as unknown as HomeJob[]}
      serverNow={new Date().toISOString()}
    />
  );
}
