import type { UserRole } from "@/lib/types";

/** Hanya izinkan path relatif internal (cegah open redirect). */
export function safeNext(next: unknown, fallback = "/"): string {
  if (typeof next !== "string" || next.length === 0) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (next.startsWith("/login") || next.startsWith("/register")) return fallback;
  return next;
}

export function roleHome(role: UserRole | null | undefined): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "capster":
      return "/capster";
    default:
      return "/account";
  }
}
