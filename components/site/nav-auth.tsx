import Link from "next/link";
import { LogOut } from "lucide-react";
import { getSessionProfile } from "@/lib/auth";
import { signOutAction } from "@/app/actions/auth";
import { buttonClass } from "@/components/ui/button";
import { roleHome } from "@/lib/safe-redirect";

const ROLE_LABEL = { admin: "Admin", capster: "Dashboard", customer: "Akun saya" } as const;

/** Bagian header yang bergantung sesi (dibungkus Suspense di header). */
export async function NavAuth() {
  const profile = await getSessionProfile();
  if (!profile) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className={buttonClass("ghost", "sm")}>
          Masuk
        </Link>
        <Link href="/register" className={buttonClass("primary", "sm")}>
          Daftar
        </Link>
      </div>
    );
  }
  const firstName = profile.full_name.split(" ")[0] || "Kamu";
  return (
    <div className="flex items-center gap-2">
      <Link href={roleHome(profile.role)} className={buttonClass("outline", "sm")}>
        <span className="max-w-28 truncate">{ROLE_LABEL[profile.role]}</span>
        <span className="hidden font-sans text-xs normal-case tracking-normal text-zinc-400 md:inline">
          · {firstName}
        </span>
      </Link>
      <form action={signOutAction}>
        <button type="submit" className={buttonClass("ghost", "sm", "px-3")} aria-label="Keluar">
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}

export function NavAuthFallback() {
  return <div className="h-9 w-36 animate-pulse rounded-full bg-white/5" />;
}
