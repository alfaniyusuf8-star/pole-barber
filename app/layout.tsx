import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { BRAND } from "@/lib/constants";
import "./globals.css";

// Font di-host sendiri (next/font/local) -> tidak bergantung Google Fonts saat build.
const bebas = localFont({
  src: "./fonts/BebasNeue-Regular.woff2",
  variable: "--font-bebas",
  weight: "400",
  display: "swap",
  fallback: ["Impact", "Arial Narrow", "sans-serif"],
});

const workSans = localFont({
  src: [
    { path: "./fonts/WorkSans-Variable.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/WorkSans-Variable-Italic.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-work",
  display: "swap",
});

const jetbrains = localFont({
  src: "./fonts/JetBrainsMono-Variable.woff2",
  variable: "--font-jetbrains",
  weight: "100 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} — Booking barbershop multi-cabang`,
    template: `%s · ${BRAND.name}`,
  },
  description:
    "Booking potong rambut online di semua cabang, lihat status capster & antrian live, lookbook, membership, dan home service.",
  applicationName: BRAND.name,
};

export const viewport: Viewport = {
  themeColor: "#050505",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${bebas.variable} ${workSans.variable} ${jetbrains.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-ink text-zinc-100">{children}</body>
    </html>
  );
}
