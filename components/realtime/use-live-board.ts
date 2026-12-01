"use client";

import { useEffect, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { Capster, QueueCount } from "@/lib/types";

export type LiveState = "connecting" | "live" | "polling";

type CapsterPatch = Pick<Capster, "id" | "status" | "status_updated_at"> & Partial<Capster>;

/**
 * Status capster + antrian per cabang secara realtime.
 * - Realtime: postgres_changes di tabel capsters & branch_queue_live (publik, RLS read),
 *   difilter tenant_id supaya hanya menerima perubahan toko ini.
 * - Fallback: polling RPC get_branch_queue_count tiap 45 dtk & saat tab aktif lagi.
 */
export function useLiveBoard(
  initialCapsters: Capster[],
  initialQueue: QueueCount[],
  channelName: string,
  tenantId: string,
) {
  const [capsters, setCapsters] = useState(initialCapsters);
  const [queue, setQueue] = useState<Record<string, QueueCount>>(() =>
    Object.fromEntries(initialQueue.map((q) => [q.branch_id, q])),
  );
  const [live, setLive] = useState<LiveState>("connecting");

  useEffect(() => {
    const supabase = getBrowserSupabase();
    let cancelled = false;

    const applyCapster = (row: CapsterPatch) =>
      setCapsters((prev) => prev.map((c) => (c.id === row.id ? { ...c, ...row } : c)));

    const refresh = async () => {
      const [caps, q] = await Promise.all([
        supabase
          .from("capsters")
          .select("id, status, status_updated_at")
          .eq("tenant_id", tenantId)
          .eq("is_active", true),
        supabase.rpc("get_branch_queue_count", { p_tenant_id: tenantId }),
      ]);
      if (cancelled) return;
      if (caps.data) {
        const byId = new Map((caps.data as CapsterPatch[]).map((c) => [c.id, c]));
        setCapsters((prev) => prev.map((c) => ({ ...c, ...(byId.get(c.id) ?? {}) })));
      }
      if (q.data) {
        setQueue(Object.fromEntries((q.data as QueueCount[]).map((r) => [r.branch_id, r])));
      }
    };

    const channel = supabase
      .channel(`${channelName}-${tenantId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "capsters", filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          applyCapster(payload.new as CapsterPatch);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "branch_queue_live", filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          const row = payload.new as QueueCount | undefined;
          if (row?.branch_id) {
            setQueue((prev) => ({ ...prev, [row.branch_id]: { ...prev[row.branch_id], ...row } }));
          }
        },
      )
      .subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") setLive("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setLive("polling");
      });

    const connectTimeout = window.setTimeout(() => setLive((v) => (v === "connecting" ? "polling" : v)), 8000);
    const interval = window.setInterval(refresh, 45_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearTimeout(connectTimeout);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [channelName, tenantId]);

  return { capsters, queue, live };
}
