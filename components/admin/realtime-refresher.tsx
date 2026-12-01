"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Radio } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";

/** Re-render halaman server saat tabel berubah (realtime), dengan polling cadangan. */
export function RealtimeRefresher({
  tables,
  channel,
  tenantId,
  intervalMs = 30_000,
}: {
  tables: string[];
  channel: string;
  /** Hanya perubahan milik toko ini yang memicu refresh. */
  tenantId: string;
  intervalMs?: number;
}) {
  const router = useRouter();
  const [live, setLive] = useState<"connecting" | "live" | "polling">("connecting");
  const tableKey = tables.join(",");

  useEffect(() => {
    const supabase = getBrowserSupabase();
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => router.refresh(), 400);
    };
    let ch = supabase.channel(`${channel}-${tenantId}`);
    for (const table of tableKey.split(",")) {
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `tenant_id=eq.${tenantId}` },
        refresh,
      );
    }
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") setLive("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setLive("polling");
    });
    const connectTimeout = window.setTimeout(() => setLive((v) => (v === "connecting" ? "polling" : v)), 8000);
    const poll = window.setInterval(() => router.refresh(), intervalMs);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(connectTimeout);
      window.clearInterval(poll);
      void supabase.removeChannel(ch);
    };
  }, [router, channel, tableKey, intervalMs, tenantId]);

  return (
    <Badge tone={live === "live" ? "green" : live === "polling" ? "amber" : "zinc"} dot pulse>
      <Radio className="size-3" />{" "}
      {live === "live"
        ? "realtime"
        : live === "polling"
          ? `refresh ${Math.round(intervalMs / 1000)} dtk`
          : "menghubungkan"}
    </Badge>
  );
}
