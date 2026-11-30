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
  intervalMs = 30_000,
}: {
  tables: string[];
  channel: string;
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
    let ch = supabase.channel(channel);
    for (const table of tableKey.split(",")) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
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
  }, [router, channel, tableKey, intervalMs]);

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
