"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  Crown,
  Globe,
  Ticket,
  CreditCard,
  Palette,
  Building2,
  House,
  Images,
  LayoutDashboard,
  ScanLine,
  Scissors,
  UserRound,
  Users,
} from "lucide-react";
import { cn } from "@/lib/format";

const ITEMS = [
  { href: "/admin", label: "Ringkasan", icon: LayoutDashboard },
  { href: "/admin/bookings", label: "Booking & antrian", icon: CalendarClock },
  { href: "/checkin", label: "Check-in QR", icon: ScanLine },
  { href: "/admin/home-service", label: "Home service", icon: House },
  { href: "/admin/loyalty", label: "Loyalitas", icon: Ticket },
  { href: "/admin/memberships", label: "Membership", icon: Crown },
  { href: "/admin/branches", label: "Cabang", icon: Building2 },
  { href: "/admin/services", label: "Layanan & harga", icon: Scissors },
  { href: "/admin/capsters", label: "Capster", icon: UserRound },
  { href: "/admin/lookbook", label: "Lookbook", icon: Images },
  { href: "/admin/users", label: "Pengguna", icon: Users },
  { href: "/admin/tampilan", label: "Tampilan website", icon: Palette },
  { href: "/admin/domain", label: "Domain", icon: Globe },
  { href: "/admin/billing", label: "Langganan", icon: CreditCard },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigasi admin" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {ITEMS.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] transition",
              active ? "bg-pole-red text-white glow-red" : "text-zinc-400 hover:bg-white/5 hover:text-white",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
