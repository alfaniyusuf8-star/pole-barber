"use client";

import { useEffect, useState } from "react";
import { CapsterStatusBadge } from "@/components/ui/badge";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { CAPSTER_STATUS } from "@/lib/constants";
import type { CapsterStatus } from "@/lib/types";

export function LiveCapsterStatus({ capsterId, initial }: { capsterId: string; initial: CapsterStatus }) {
  const [status, setStatus] = useState<CapsterStatus>(initial);
  useEffect(() => {
    const supabase = getBrowserSupabase();
    const channel = supabase
      .channel(`capster-${capsterId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "capsters", filter: `id=eq.${capsterId}` },
        (payload) => setStatus((payload.new as { status: CapsterStatus }).status),
      )
      .subscribe();
    const poll = window.setInterval(async () => {
      const { data } = await supabase.from("capsters").select("status").eq("id", capsterId).maybeSingle();
      if (data) setStatus(data.status as CapsterStatus);
    }, 45_000);
    return () => {
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [capsterId]);
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <CapsterStatusBadge status={status} />
      <span className="text-sm text-zinc-400">{CAPSTER_STATUS[status].hint}</span>
    </div>
  );
}
