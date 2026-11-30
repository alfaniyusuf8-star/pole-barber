import { minutesToTime, timeToMinutes, zonedTimeToUtc } from "@/lib/time";

export type SlotState = "available" | "full" | "past";

export interface Slot {
  /** Jam lokal cabang, "HH:mm" */
  time: string;
  /** ISO UTC untuk dikirim ke create_booking */
  startsAt: string;
  state: SlotState;
  freeCapsterIds: string[];
}

export interface BusyRange {
  capster_id: string;
  starts_at: string;
  ends_at: string;
}

export interface BuildSlotsInput {
  date: string; // YYYY-MM-DD (zona cabang)
  timeZone: string;
  openTime: string; // "10:00:00"
  closeTime: string; // "22:00:00"
  slotMinutes: number;
  durationMin: number;
  /** Capster yang dipertimbangkan (1 kalau user pilih capster tertentu, semua kalau "siapa saja"). */
  capsterIds: string[];
  busy: BusyRange[];
  now: Date;
  /** Jeda minimal dari sekarang (menit). Server menolak < 5 menit. */
  leadMinutes?: number;
}

/**
 * Grid slot per 30 menit (atau slot_minutes cabang). Aturan sama persis dengan
 * validasi di RPC create_booking: sejajar dari jam buka, selesai <= jam tutup,
 * dan tidak bertabrakan dengan booking capster.
 */
export function buildSlots(input: BuildSlotsInput): Slot[] {
  const { date, timeZone, slotMinutes, durationMin, capsterIds, busy, now } = input;
  const lead = input.leadMinutes ?? 10;
  const open = timeToMinutes(input.openTime);
  const close = timeToMinutes(input.closeTime);
  const earliest = now.getTime() + lead * 60_000;

  const busyByCapster = new Map<string, { s: number; e: number }[]>();
  for (const b of busy) {
    const list = busyByCapster.get(b.capster_id) ?? [];
    list.push({ s: new Date(b.starts_at).getTime(), e: new Date(b.ends_at).getTime() });
    busyByCapster.set(b.capster_id, list);
  }

  const slots: Slot[] = [];
  for (let t = open; t + durationMin <= close; t += slotMinutes) {
    const time = minutesToTime(t);
    const start = zonedTimeToUtc(date, time, timeZone);
    const s = start.getTime();
    const e = s + durationMin * 60_000;

    if (s < earliest) {
      slots.push({ time, startsAt: start.toISOString(), state: "past", freeCapsterIds: [] });
      continue;
    }
    const free = capsterIds.filter((id) => (busyByCapster.get(id) ?? []).every((r) => !(r.s < e && r.e > s)));
    slots.push({
      time,
      startsAt: start.toISOString(),
      state: free.length > 0 ? "available" : "full",
      freeCapsterIds: free,
    });
  }
  return slots;
}

export function summarizeSlots(slots: Slot[]) {
  return {
    available: slots.filter((s) => s.state === "available").length,
    full: slots.filter((s) => s.state === "full").length,
    past: slots.filter((s) => s.state === "past").length,
  };
}
