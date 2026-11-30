// Utilitas zona waktu tanpa dependensi. Setiap cabang punya timezone sendiri
// (WIB/WITA/WIT), jadi semua perhitungan jam dilakukan di zona cabang.

/** Offset zona (menit) pada instan tertentu, mis. Asia/Jakarta -> 420. */
export function tzOffsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  }).formatToParts(at);
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const match = name.match(/GMT([+-])(\d{1,2}):?(\d{2})?/);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

/** "2026-12-01" + "10:30" di zona cabang -> Date (UTC). */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const firstOffset = tzOffsetMinutes(timeZone, new Date(guess));
  let ts = guess - firstOffset * 60_000;
  const secondOffset = tzOffsetMinutes(timeZone, new Date(ts));
  if (secondOffset !== firstOffset) ts = guess - secondOffset * 60_000;
  return new Date(ts);
}

/** Tanggal lokal (YYYY-MM-DD) di zona tertentu. */
export function dateInTz(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Jam lokal (HH:mm) di zona tertentu. */
export function timeInTz(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function dayRangeUtc(date: string, timeZone: string): { start: Date; end: Date } {
  return {
    start: zonedTimeToUtc(date, "00:00", timeZone),
    end: zonedTimeToUtc(addDays(date, 1), "00:00", timeZone),
  };
}

/** "10:00:00" -> menit sejak tengah malam. */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function tzLabel(timeZone: string): string {
  switch (timeZone) {
    case "Asia/Jakarta":
    case "Asia/Pontianak":
      return "WIB";
    case "Asia/Makassar":
      return "WITA";
    case "Asia/Jayapura":
      return "WIT";
    default: {
      // Zona lain: singkatan dari Intl (mis. "GMT+8" / "EST"), fallback ke nama kota.
      try {
        const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
          .formatToParts(new Date())
          .find((p) => p.type === "timeZoneName")?.value;
        return part ?? timeZone.split("/").pop()!.replace(/_/g, " ");
      } catch {
        return timeZone;
      }
    }
  }
}

/** Format tanggal/jam berbahasa Indonesia di zona cabang. */
export function formatInTz(at: Date | string, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  const date = typeof at === "string" ? new Date(at) : at;
  return new Intl.DateTimeFormat("id-ID", { timeZone, ...options }).format(date);
}

export function formatDateLong(at: Date | string, timeZone: string) {
  return formatInTz(at, timeZone, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function formatDateShort(at: Date | string, timeZone: string) {
  return formatInTz(at, timeZone, { weekday: "short", day: "numeric", month: "short" });
}

export function formatTime(at: Date | string, timeZone: string) {
  return timeInTz(typeof at === "string" ? new Date(at) : at, timeZone);
}

/** Label chip tanggal: "Hari ini", "Besok", atau "Sen 2". */
export function dayChipLabel(date: string, today: string): { top: string; bottom: string } {
  const [y, m, d] = date.split("-").map(Number);
  const asDate = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(asDate);
  const month = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(asDate);
  if (date === today) return { top: "Hari ini", bottom: `${d} ${month}` };
  if (date === addDays(today, 1)) return { top: "Besok", bottom: `${d} ${month}` };
  return { top: weekday, bottom: `${d} ${month}` };
}

/** Waktu sekarang (ms) untuk Server Component yang memang dirender per request. */
export function serverNowMs(): number {
  return Date.now();
}
