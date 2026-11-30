"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookingStatusBadge } from "@/components/ui/badge";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { stopwatch } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

interface QueueInfo {
  status: BookingStatus;
  queue_number: number | null;
  ahead: number;
  ahead_same_capster: number;
  in_service: number;
  started_at: string | null;
}

/** Status booking milik customer, update live (realtime + polling ringan). */
export function LiveBookingStatus({
  bookingId,
  initial,
  serverNow,
}: {
  bookingId: string;
  initial: QueueInfo;
  serverNow: string;
}) {
  const router = useRouter();
  const [info, setInfo] = useState<QueueInfo>(initial);
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  const statusRef = useRef(initial.status);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase.rpc("get_queue_position", { p_booking_id: bookingId });
      if (!cancelled && data) {
        const next = data as QueueInfo;
        setInfo(next);
        if (next.status !== statusRef.current) {
          statusRef.current = next.status;
          router.refresh();
        }
      }
    };
    const channel = supabase
      .channel(`booking-${bookingId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "bookings", filter: `id=eq.${bookingId}` },
        () => {
          void load();
        },
      )
      .subscribe();
    const poll = window.setInterval(load, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [bookingId, router]);

  useEffect(() => {
    if (info.status !== "in_progress") return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [info.status]);

  const active = info.status === "checked_in" || info.status === "in_progress";
  return (
    <div className="space-y-3" aria-live="polite">
      <BookingStatusBadge status={info.status} />
      {info.status === "in_progress" && info.started_at ? (
        <p className="font-mono text-4xl font-semibold text-pole-red-hi">
          {stopwatch((now - new Date(info.started_at).getTime()) / 1000)}
        </p>
      ) : null}
      {active && info.queue_number ? (
        <p className="font-display text-5xl uppercase leading-none text-white">Antrian #{info.queue_number}</p>
      ) : null}
      {info.status === "checked_in" ? (
        <p className="text-sm text-zinc-300">
          <b className="text-white">{info.ahead}</b> orang menunggu di depanmu
          {info.ahead_same_capster !== info.ahead ? ` (${info.ahead_same_capster} untuk capster-mu)` : ""} ·{" "}
          {info.in_service} sedang dipotong
        </p>
      ) : null}
    </div>
  );
}
