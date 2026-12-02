"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { promoActive, promoKey, type Promo } from "@/lib/site";
import { buttonClass } from "@/components/ui/button";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Sudah ditutup pengunjung ini? (sessionStorage = per kunjungan, localStorage = per hari / selamanya) */
function dismissed(p: Promo, key: string) {
  try {
    if (p.frequency === "every_visit") return Boolean(sessionStorage.getItem(key));
    const v = localStorage.getItem(key);
    return Boolean(v) && (p.frequency === "once" || v === today());
  } catch {
    return false;
  }
}

function remember(p: Promo, key: string) {
  try {
    if (p.frequency === "every_visit") sessionStorage.setItem(key, "1");
    else localStorage.setItem(key, today());
  } catch {
    // mode privat / storage penuh: promo cukup ditutup untuk halaman ini saja
  }
}

/**
 * Promo dari owner (Admin → Tampilan website → Promo): popup di tengah layar atau bilah di atas,
 * selalu bisa ditutup dengan tombol silang. Di mode pratinjau selalu muncul.
 */
export function PromoBanner({ promo, preview = false }: { promo: Promo; preview?: boolean }) {
  const [open, setOpen] = useState(false);
  const key = promoKey(promo);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!promoActive(promo, today())) return;
    if (!preview && dismissed(promo, key)) return;
    // jeda singkat supaya halaman sempat tampil dulu
    const t = setTimeout(() => setOpen(true), promo.style === "popup" ? 700 : 0);
    return () => clearTimeout(t);
  }, [promo, key, preview]);

  const close = useCallback(() => {
    setOpen(false);
    if (!preview) remember(promo, key);
  }, [promo, key, preview]);

  useEffect(() => {
    if (!open || promo.style !== "popup") return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, promo.style, close]);

  if (!open) return null;

  const button =
    promo.button_label && promo.button_url ? (
      <a
        href={promo.button_url}
        onClick={close}
        data-testid="promo-cta"
        {...(promo.button_url.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
        className={buttonClass(promo.style === "bar" ? "paper" : "primary", promo.style === "bar" ? "sm" : "md")}
      >
        {promo.button_label}
      </a>
    ) : null;

  if (promo.style === "bar") {
    return (
      <div
        role="region"
        aria-label="Promo"
        data-testid="promo-bar"
        className="relative z-50 bg-pole-red px-12 py-3 text-center"
        style={{ color: "#fff" }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
          {promo.title ? <strong className="font-semibold">{promo.title}</strong> : null}
          {promo.body ? <span className="opacity-90">{promo.body}</span> : null}
          {button}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Tutup promo"
          className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full hover:bg-black/20"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && close()}
      data-testid="promo-overlay"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-title"
        data-testid="promo-popup"
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-line bg-ink-2 shadow-2xl"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label="Tutup promo"
          className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-black/60 text-[#fff] transition hover:bg-black/80"
        >
          <X className="size-5" />
        </button>
        {promo.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={promo.image_url} alt="" className="aspect-[4/3] w-full object-cover" />
        ) : (
          <div className="pole-stripes animate-pole h-3 w-full" aria-hidden />
        )}
        <div className="p-6">
          {promo.title ? (
            <p id="promo-title" className="font-display text-4xl uppercase leading-none text-white">
              {promo.title}
            </p>
          ) : null}
          {promo.body ? <p className="mt-3 whitespace-pre-line text-zinc-300">{promo.body}</p> : null}
          {button ? <div className="mt-6">{button}</div> : null}
        </div>
      </div>
    </div>
  );
}
