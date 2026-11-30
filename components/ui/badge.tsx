import type { ReactNode } from "react";
import {
  BOOKING_STATUS,
  CAPSTER_STATUS,
  HOME_SERVICE_STATUS,
  MEMBERSHIP_STATUS,
  TONE_BADGE,
  TONE_DOT,
  TONE_GLOW,
  type Tone,
} from "@/lib/constants";
import { cn } from "@/lib/format";
import type { BookingStatus, CapsterStatus, HomeServiceStatus, MembershipStatus } from "@/lib/types";

export function Badge({
  tone = "zinc",
  glow = false,
  dot = false,
  pulse = false,
  className,
  children,
}: {
  tone?: Tone;
  glow?: boolean;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase leading-none tracking-wider",
        TONE_BADGE[tone],
        glow && TONE_GLOW[tone],
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", TONE_DOT[tone], pulse && "animate-blink")} aria-hidden />}
      {children}
    </span>
  );
}

export function CapsterStatusBadge({ status, className }: { status: CapsterStatus; className?: string }) {
  const meta = CAPSTER_STATUS[status];
  return (
    <Badge tone={meta.tone} glow={status !== "off"} dot pulse={status === "available"} className={className}>
      {meta.label}
    </Badge>
  );
}

export function BookingStatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  const meta = BOOKING_STATUS[status];
  return (
    <Badge tone={meta.tone} glow={status === "in_progress" || status === "checked_in"} dot className={className}>
      {meta.label}
    </Badge>
  );
}

export function HomeServiceStatusBadge({ status }: { status: HomeServiceStatus }) {
  const meta = HOME_SERVICE_STATUS[status];
  return (
    <Badge tone={meta.tone} dot glow={status === "on_the_way"}>
      {meta.label}
    </Badge>
  );
}

export function MembershipStatusBadge({ status }: { status: MembershipStatus }) {
  const meta = MEMBERSHIP_STATUS[status];
  return (
    <Badge tone={meta.tone} dot glow={status === "active"}>
      {meta.label}
    </Badge>
  );
}
