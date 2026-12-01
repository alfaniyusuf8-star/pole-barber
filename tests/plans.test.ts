import { describe, expect, it } from "vitest";
import { GRACE_DAYS, isBlocked, periodPrice, subscriptionState } from "@/lib/plans";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 1);
const iso = (offsetDays: number) => new Date(now + offsetDays * DAY).toISOString();

describe("subscriptionState", () => {
  it("trial memakai fitur Pro dan menghitung sisa hari", () => {
    const s = subscriptionState({ status: "trial", plan: "basic", trial_ends_at: iso(13.5) }, now);
    expect(s).toMatchObject({ phase: "trial", plan: "pro", daysLeft: 14 });
    expect(isBlocked(s)).toBe(false);
  });
  it("habis -> masa tenggang lalu diblokir", () => {
    const grace = subscriptionState({ status: "trial", trial_ends_at: iso(-1) }, now);
    expect(grace.phase).toBe("grace");
    expect(grace.daysLeft).toBe(GRACE_DAYS - 1);
    expect(isBlocked(grace)).toBe(false);
    const expired = subscriptionState(
      { status: "active", plan: "pro", trial_ends_at: null, paid_until: iso(-GRACE_DAYS - 0.1) },
      now,
    );
    expect(expired.phase).toBe("expired");
    expect(isBlocked(expired)).toBe(true);
  });
  it("aktif tanpa paid_until = gratis selamanya", () => {
    const s = subscriptionState({ status: "active", plan: "bisnis", trial_ends_at: null, paid_until: null }, now);
    expect(s).toMatchObject({ phase: "free", plan: "bisnis" });
  });
  it("suspend selalu diblokir", () => {
    expect(
      isBlocked(subscriptionState({ status: "suspended", plan: "pro", trial_ends_at: null, paid_until: iso(30) }, now)),
    ).toBe(true);
  });
});

describe("periodPrice", () => {
  it("12 bulan bayar 10", () => {
    expect(periodPrice("basic", 1)).toBe(99_000);
    expect(periodPrice("pro", 12)).toBe(2_490_000);
    expect(periodPrice("pro", 2)).toBeNull();
  });
});
