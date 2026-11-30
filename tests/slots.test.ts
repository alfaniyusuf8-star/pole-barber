import { describe, expect, it } from "vitest";
import { buildSlots, summarizeSlots } from "@/lib/slots";
import { addDays, dateInTz, dayRangeUtc, timeInTz, tzOffsetMinutes, zonedTimeToUtc } from "@/lib/time";
import { rupiah, stopwatch } from "@/lib/format";
import { safeNext } from "@/lib/safe-redirect";

describe("zona waktu cabang", () => {
  it("WIB = UTC+7, WITA = UTC+8, WIT = UTC+9", () => {
    const at = new Date("2026-12-01T00:00:00Z");
    expect(tzOffsetMinutes("Asia/Jakarta", at)).toBe(420);
    expect(tzOffsetMinutes("Asia/Makassar", at)).toBe(480);
    expect(tzOffsetMinutes("Asia/Jayapura", at)).toBe(540);
  });

  it("jam lokal cabang -> UTC", () => {
    expect(zonedTimeToUtc("2026-12-01", "10:00", "Asia/Jakarta").toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-01", "10:00", "Asia/Makassar").toISOString()).toBe("2026-12-01T02:00:00.000Z");
  });

  it("menangani zona dengan DST (sanity)", () => {
    expect(zonedTimeToUtc("2026-07-01", "09:00", "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-01", "09:00", "America/New_York").toISOString()).toBe("2026-12-01T14:00:00.000Z");
  });

  it("tanggal & jam lokal, rentang hari", () => {
    const at = new Date("2026-11-30T17:30:00Z"); // 00:30 WIB tgl 1
    expect(dateInTz(at, "Asia/Jakarta")).toBe("2026-12-01");
    expect(timeInTz(at, "Asia/Jakarta")).toBe("00:30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    const r = dayRangeUtc("2026-12-01", "Asia/Jakarta");
    expect(r.start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-12-01T17:00:00.000Z");
  });
});

describe("grid slot 30 menit", () => {
  const base = {
    date: "2026-12-01",
    timeZone: "Asia/Jakarta",
    openTime: "10:00:00",
    closeTime: "12:00:00",
    slotMinutes: 30,
    durationMin: 45,
    now: new Date("2026-11-30T00:00:00Z"),
  };

  it("slot terakhir harus selesai sebelum jam tutup", () => {
    const slots = buildSlots({ ...base, capsterIds: ["a"], busy: [] });
    expect(slots.map((s) => s.time)).toEqual(["10:00", "10:30", "11:00"]);
    expect(slots.every((s) => s.state === "available")).toBe(true);
    expect(slots[0].startsAt).toBe("2026-12-01T03:00:00.000Z");
  });

  it("slot bertabrakan dengan booking capster = penuh", () => {
    const busy = [{ capster_id: "a", starts_at: "2026-12-01T03:00:00Z", ends_at: "2026-12-01T03:45:00Z" }];
    const slots = buildSlots({ ...base, capsterIds: ["a"], busy });
    expect(slots.map((s) => s.state)).toEqual(["full", "full", "available"]);
  });

  it('"siapa saja": tersedia selama ada satu capster kosong', () => {
    const busy = [{ capster_id: "a", starts_at: "2026-12-01T03:00:00Z", ends_at: "2026-12-01T03:45:00Z" }];
    const slots = buildSlots({ ...base, capsterIds: ["a", "b"], busy });
    expect(slots[0].state).toBe("available");
    expect(slots[0].freeCapsterIds).toEqual(["b"]);
    expect(summarizeSlots(slots)).toEqual({ available: 3, full: 0, past: 0 });
  });

  it("slot yang sudah lewat (plus jeda) ditandai past", () => {
    const now = new Date("2026-12-01T03:25:00Z"); // 10:25 WIB
    const slots = buildSlots({ ...base, capsterIds: ["a"], busy: [], now, leadMinutes: 10 });
    expect(slots.map((s) => s.state)).toEqual(["past", "past", "available"]);
  });
});

describe("format & keamanan redirect", () => {
  it("rupiah & stopwatch", () => {
    expect(rupiah(95000)).toBe("Rp95.000");
    expect(stopwatch(75)).toBe("01:15");
    expect(stopwatch(3725)).toBe("1:02:05");
  });
  it("safeNext menolak open redirect", () => {
    expect(safeNext("/?b=kemang#booking")).toBe("/?b=kemang#booking");
    expect(safeNext("//evil.com", "/x")).toBe("/x");
    expect(safeNext("https://evil.com", "/x")).toBe("/x");
    expect(safeNext("/\\evil.com", "/x")).toBe("/x");
  });
});
