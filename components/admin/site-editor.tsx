"use client";

import { useActionState, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Eye,
  ImageUp,
  Loader2,
  Plus,
  Rocket,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { siteEditorAction, type SiteEditorState } from "@/app/actions/site";
import {
  DEFAULT_FOOTER_TAGLINE,
  DEFAULT_HERO,
  PROMO_FREQUENCIES,
  SECTION_META,
  TEMPLATES,
  TEMPLATE_ACCENTS,
  parseHeroTitle,
  type Promo,
  type SectionId,
  type SiteSection,
  type SiteSettings,
  type TemplateId,
} from "@/lib/site";
import { ImagePicker, uploadImage } from "@/components/admin/image-picker";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/format";

const TABS = [
  { id: "template", label: "Template" },
  { id: "identity", label: "Identitas" },
  { id: "hero", label: "Hero" },
  { id: "sections", label: "Susunan & teks" },
  { id: "content", label: "Konten" },
  { id: "promo", label: "Promo" },
  { id: "seo", label: "SEO" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Contoh warna kecil untuk kartu template. */
const SWATCH: Record<TemplateId, { bg: string; paper: string; text: string }> = {
  neon: { bg: "#050505", paper: "#f3f1ec", text: "#ffffff" },
  klasik: { bg: "#17110d", paper: "#f4ead8", text: "#f4ead8" },
  minimal: { bg: "#fafaf9", paper: "#18181b", text: "#18181b" },
};

export function SiteEditor({
  initial,
  folder,
  badgeAllowed,
  publishedAt,
  siteUrl,
}: {
  initial: SiteSettings;
  folder: string;
  badgeAllowed: boolean;
  publishedAt: string | null;
  siteUrl: string;
}) {
  const [s, setS] = useState<SiteSettings>(initial);
  const [tab, setTab] = useState<Tab>("template");
  const [state, action, pending] = useActionState<SiteEditorState, FormData>(siteEditorAction, null);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => setS((p) => ({ ...p, [key]: value }));
  const [openRow, setOpenRow] = useState<SectionId | null>(null);
  const setSection = (id: SectionId, patch: Partial<SiteSection>) =>
    setS((p) => ({
      ...p,
      sections: p.sections.map((x) => {
        if (x.id !== id) return x;
        const next: SiteSection = { ...x, ...patch };
        for (const k of ["title", "eyebrow", "description", "button", "nav"] as const) if (!next[k]) delete next[k];
        return next;
      }),
    }));
  const setPromo = (patch: Partial<Promo>) => setS((p) => ({ ...p, promo: { ...p.promo, ...patch } }));
  const accents = TEMPLATE_ACCENTS[s.template];
  const moveSection = (i: number, d: -1 | 1) =>
    setS((p) => {
      const next = [...p.sections];
      const j = i + d;
      if (j < 0 || j >= next.length) return p;
      [next[i], next[j]] = [next[j]!, next[i]!];
      return { ...p, sections: next };
    });

  return (
    <form action={action} className="pb-28">
      <input type="hidden" name="data" value={JSON.stringify(s)} />

      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-full border px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition",
              tab === t.id
                ? "border-pole-blue bg-pole-blue text-white glow-blue"
                : "border-line text-zinc-400 hover:border-white/40 hover:text-white",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      {state?.ok ? (
        <div className="mb-4">
          <FormAlert tone="success">{state.ok}</FormAlert>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- TEMPLATE */}
      {tab === "template" ? (
        <div className="space-y-8">
          <div className="grid gap-4 md:grid-cols-3">
            {TEMPLATES.map((t) => {
              const sw = SWATCH[t.id];
              const ac = TEMPLATE_ACCENTS[t.id];
              const active = s.template === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-template-option={t.id}
                  onClick={() => setS((p) => ({ ...p, template: t.id, accent: null, accent2: null }))}
                  className={cn(
                    "overflow-hidden rounded-3xl border text-left transition",
                    active ? "border-pole-red glow-red" : "border-line hover:border-white/40",
                  )}
                >
                  <div className="h-32 p-4" style={{ background: sw.bg }}>
                    <div
                      className="text-3xl leading-none"
                      style={{
                        color: sw.text,
                        fontFamily:
                          t.id === "klasik"
                            ? "var(--font-dmserif)"
                            : t.id === "minimal"
                              ? "var(--font-work)"
                              : "var(--font-bebas)",
                        fontWeight: t.id === "minimal" ? 700 : 400,
                        textTransform: t.id === "neon" ? "uppercase" : "none",
                      }}
                    >
                      Potong <span style={{ color: ac.primary }}>rapi.</span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <span className="h-6 w-16 rounded-full" style={{ background: ac.primary }} />
                      <span className="h-6 w-10 rounded-full" style={{ background: ac.secondary }} />
                    </div>
                    <div className="mt-3 h-4 rounded" style={{ background: sw.paper }} />
                  </div>
                  <div className="bg-ink-2 p-4">
                    <p className="flex items-center justify-between font-display text-3xl uppercase text-white">
                      {t.name} {active ? <Check className="size-5 text-emerald-400" /> : null}
                    </p>
                    <p className="mt-1 text-sm text-zinc-400">{t.blurb}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <ColorField
              label="Warna utama"
              value={s.accent ?? accents.primary}
              custom={s.accent !== null}
              onChange={(v) => set("accent", v)}
              onReset={() => set("accent", null)}
              testId="accent"
            />
            <ColorField
              label="Warna kedua"
              value={s.accent2 ?? accents.secondary}
              custom={s.accent2 !== null}
              onChange={(v) => set("accent2", v)}
              onReset={() => set("accent2", null)}
            />
          </div>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- IDENTITAS */}
      {tab === "identity" ? (
        <div className="grid max-w-3xl gap-6">
          <ImagePicker
            label="Logo (opsional, kotak/PNG transparan)"
            value={s.logo_url}
            onChange={(v) => set("logo_url", v)}
            folder={`${folder}/site`}
            square
            testId="logo-url"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Instagram" htmlFor="ig" hint="tanpa @">
              <Input
                id="ig"
                value={s.social.instagram}
                onChange={(e) => set("social", { ...s.social, instagram: e.target.value })}
                placeholder="namatoko"
              />
            </Field>
            <Field label="TikTok" htmlFor="tt" hint="tanpa @">
              <Input
                id="tt"
                value={s.social.tiktok}
                onChange={(e) => set("social", { ...s.social, tiktok: e.target.value })}
              />
            </Field>
            <Field label="Facebook" htmlFor="fb">
              <Input
                id="fb"
                value={s.social.facebook}
                onChange={(e) => set("social", { ...s.social, facebook: e.target.value })}
              />
            </Field>
            <Field label="WhatsApp" htmlFor="wa" hint="mis. 0812…">
              <Input
                id="wa"
                inputMode="tel"
                value={s.social.whatsapp}
                onChange={(e) => set("social", { ...s.social, whatsapp: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Tulisan di footer" htmlFor="footer-tagline" hint="di bawah logo, bagian paling bawah">
            <Textarea
              id="footer-tagline"
              rows={2}
              maxLength={300}
              value={s.footer.tagline}
              placeholder={DEFAULT_FOOTER_TAGLINE}
              onChange={(e) => set("footer", { tagline: e.target.value })}
            />
          </Field>
          <Checkbox
            label="Tampilkan tombol WhatsApp melayang di pojok layar"
            checked={s.whatsapp_float}
            onChange={(e) => set("whatsapp_float", e.target.checked)}
            name="wa_float"
          />
          <Checkbox
            label={
              <>
                Sembunyikan tulisan “Dibuat dengan …” di footer
                {!badgeAllowed ? <span className="ml-2 text-amber-400">(paket Pro ke atas)</span> : null}
              </>
            }
            checked={s.hide_badge}
            disabled={!badgeAllowed}
            onChange={(e) => set("hide_badge", e.target.checked)}
            name="hide_badge"
          />
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- HERO */}
      {tab === "hero" ? (
        <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-5">
            <Field label="Tulisan kecil di atas judul" htmlFor="hero-eyebrow" hint="kosong = nama toko · kota">
              <Input
                id="hero-eyebrow"
                maxLength={80}
                value={s.hero.eyebrow}
                placeholder="mis. Barbershop keluarga · Bandung"
                onChange={(e) => set("hero", { ...s.hero, eyebrow: e.target.value })}
              />
            </Field>
            <Field
              label="Judul besar"
              htmlFor="hero-title"
              hint="Enter = baris baru · *kata* = warna utama · _kata_ = warna kedua"
            >
              <Textarea
                id="hero-title"
                rows={4}
                maxLength={120}
                value={s.hero.title}
                placeholder={DEFAULT_HERO.title}
                onChange={(e) => set("hero", { ...s.hero, title: e.target.value })}
              />
            </Field>
            <Field label="Kalimat pendukung" htmlFor="hero-sub">
              <Textarea
                id="hero-sub"
                rows={3}
                maxLength={300}
                value={s.hero.subtitle}
                placeholder={DEFAULT_HERO.subtitle}
                onChange={(e) => set("hero", { ...s.hero, subtitle: e.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tombol utama" htmlFor="hero-cta">
                <Input
                  id="hero-cta"
                  maxLength={30}
                  value={s.hero.cta_label}
                  placeholder={DEFAULT_HERO.cta_label}
                  onChange={(e) => set("hero", { ...s.hero, cta_label: e.target.value })}
                />
              </Field>
              <Field label="Tombol kedua" htmlFor="hero-cta2">
                <Input
                  id="hero-cta2"
                  maxLength={30}
                  value={s.hero.cta2_label}
                  placeholder={DEFAULT_HERO.cta2_label}
                  onChange={(e) => set("hero", { ...s.hero, cta2_label: e.target.value })}
                />
              </Field>
            </div>
            <ImagePicker
              label="Foto latar (opsional)"
              value={s.hero.image_url}
              onChange={(v) => set("hero", { ...s.hero, image_url: v })}
              folder={`${folder}/site`}
              testId="hero-image"
            />
          </div>
          <div className="rounded-3xl border border-line bg-ink-2 p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Contoh judul</p>
            <p className="mt-3 font-display text-5xl uppercase leading-[0.9] text-white">
              {parseHeroTitle(s.hero.title || DEFAULT_HERO.title).map((line, i) => (
                <span key={i} className="block">
                  {line.map((t, j) => (
                    <span
                      key={j}
                      style={{
                        color:
                          t.tone === "primary"
                            ? (s.accent ?? accents.primary)
                            : t.tone === "secondary"
                              ? (s.accent2 ?? accents.secondary)
                              : undefined,
                      }}
                    >
                      {t.text}
                    </span>
                  ))}
                </span>
              ))}
            </p>
          </div>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- SUSUNAN */}
      {tab === "sections" ? (
        <div className="max-w-3xl space-y-3" data-testid="section-list">
          <p className="text-sm text-zinc-400">
            Nyalakan / matikan bagian halaman, ubah urutan, dan klik <b>Teks</b> untuk mengganti tulisan di setiap
            bagian. Kolom yang dikosongkan memakai tulisan bawaan.
          </p>
          {s.sections.map((sec, i) => {
            const meta = SECTION_META[sec.id];
            const expanded = openRow === sec.id;
            const edited = Boolean(sec.title || sec.eyebrow || sec.description || sec.button || sec.nav);
            return (
              <div
                key={sec.id}
                data-section-row={sec.id}
                className={cn("rounded-2xl border border-line bg-ink-2", !sec.visible && "opacity-60")}
              >
                <div className="flex flex-wrap items-center gap-3 p-3">
                  <input
                    type="checkbox"
                    aria-label={`Tampilkan ${meta.label}`}
                    checked={sec.visible}
                    onChange={(e) => setSection(sec.id, { visible: e.target.checked })}
                    className="size-5 accent-[var(--color-pole-blue)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">{meta.label}</span>
                    <span className="block truncate text-xs text-zinc-500">{sec.title || meta.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenRow(expanded ? null : sec.id)}
                    aria-expanded={expanded}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em]",
                      edited ? "border-pole-blue text-pole-blue-hi" : "border-line text-zinc-300",
                    )}
                  >
                    Teks <ChevronDown className={cn("size-3.5 transition", expanded && "rotate-180")} />
                  </button>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-label="Naik"
                      onClick={() => moveSection(i, -1)}
                      disabled={i === 0}
                      className="grid size-9 place-items-center rounded-full border border-line text-zinc-300 disabled:opacity-30"
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Turun"
                      onClick={() => moveSection(i, 1)}
                      disabled={i === s.sections.length - 1}
                      className="grid size-9 place-items-center rounded-full border border-line text-zinc-300 disabled:opacity-30"
                    >
                      <ArrowDown className="size-4" />
                    </button>
                  </div>
                </div>
                {expanded ? (
                  <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
                    <Field label="Tulisan kecil di atas judul" htmlFor={`${sec.id}-eyebrow`}>
                      <Input
                        id={`${sec.id}-eyebrow`}
                        maxLength={60}
                        value={sec.eyebrow ?? ""}
                        placeholder={meta.eyebrow}
                        onChange={(e) => setSection(sec.id, { eyebrow: e.target.value })}
                      />
                    </Field>
                    <Field label="Judul" htmlFor={`${sec.id}-title`}>
                      <Input
                        id={`${sec.id}-title`}
                        maxLength={80}
                        value={sec.title ?? ""}
                        placeholder={meta.title}
                        onChange={(e) => setSection(sec.id, { title: e.target.value })}
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label="Keterangan (opsional)" htmlFor={`${sec.id}-desc`} hint="tampil di samping judul">
                        <Textarea
                          id={`${sec.id}-desc`}
                          rows={2}
                          maxLength={400}
                          value={sec.description ?? ""}
                          placeholder={meta.description ?? "Kosongkan kalau tidak perlu"}
                          onChange={(e) => setSection(sec.id, { description: e.target.value })}
                        />
                      </Field>
                    </div>
                    {meta.button ? (
                      <Field label="Tulisan tombol" htmlFor={`${sec.id}-button`}>
                        <Input
                          id={`${sec.id}-button`}
                          maxLength={30}
                          value={sec.button ?? ""}
                          placeholder={meta.button}
                          onChange={(e) => setSection(sec.id, { button: e.target.value })}
                        />
                      </Field>
                    ) : null}
                    {meta.nav ? (
                      <Field label="Nama di menu atas" htmlFor={`${sec.id}-nav`}>
                        <Input
                          id={`${sec.id}-nav`}
                          maxLength={24}
                          value={sec.nav ?? ""}
                          placeholder={meta.nav}
                          onChange={(e) => setSection(sec.id, { nav: e.target.value })}
                        />
                      </Field>
                    ) : null}
                    {edited ? (
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          className={buttonClass("ghost", "sm")}
                          onClick={() =>
                            setSection(sec.id, {
                              title: undefined,
                              eyebrow: undefined,
                              description: undefined,
                              button: undefined,
                              nav: undefined,
                            })
                          }
                        >
                          Kembalikan tulisan bawaan
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          <p className="text-xs text-zinc-500">
            Tentang kami, Galeri, Testimoni, dan FAQ baru tampil kalau isinya sudah diisi di tab Konten.
          </p>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- PROMO */}
      {tab === "promo" ? (
        <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
          <div className="space-y-5">
            <Checkbox
              name="promo_enabled"
              label="Tampilkan promo saat pelanggan membuka website"
              checked={s.promo.enabled}
              onChange={(e) => setPromo({ enabled: e.target.checked })}
            />
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Bentuk promo">
              {(
                [
                  { id: "popup", label: "Popup", hint: "Kotak di tengah layar, bisa ditutup (×)" },
                  { id: "bar", label: "Bilah atas", hint: "Pita tipis di atas menu, bisa ditutup (×)" },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={s.promo.style === o.id}
                  data-promo-style={o.id}
                  onClick={() => setPromo({ style: o.id })}
                  className={cn(
                    "rounded-2xl border p-4 text-left transition",
                    s.promo.style === o.id ? "border-pole-red glow-red" : "border-line hover:border-white/40",
                  )}
                >
                  <span className="block font-semibold text-white">{o.label}</span>
                  <span className="mt-1 block text-xs text-zinc-400">{o.hint}</span>
                </button>
              ))}
            </div>
            <Field label="Judul promo" htmlFor="promo-title">
              <Input
                id="promo-title"
                maxLength={80}
                value={s.promo.title}
                placeholder="mis. Diskon 20% potong rambut!"
                onChange={(e) => setPromo({ title: e.target.value })}
              />
            </Field>
            <Field label="Keterangan" htmlFor="promo-body">
              <Textarea
                id="promo-body"
                rows={3}
                maxLength={300}
                value={s.promo.body}
                placeholder="mis. Khusus Senin–Kamis sampai akhir bulan. Tunjukkan promo ini ke kasir."
                onChange={(e) => setPromo({ body: e.target.value })}
              />
            </Field>
            {s.promo.style === "popup" ? (
              <ImagePicker
                label="Gambar / poster promo (opsional)"
                value={s.promo.image_url}
                onChange={(v) => setPromo({ image_url: v })}
                folder={`${folder}/site`}
                testId="promo-image"
              />
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tulisan tombol (opsional)" htmlFor="promo-btn">
                <Input
                  id="promo-btn"
                  maxLength={30}
                  value={s.promo.button_label}
                  placeholder="mis. Booking sekarang"
                  onChange={(e) => setPromo({ button_label: e.target.value })}
                />
              </Field>
              <Field label="Tombol menuju" htmlFor="promo-url" hint="#booking, /membership, atau https://…">
                <Input
                  id="promo-url"
                  maxLength={500}
                  value={s.promo.button_url}
                  placeholder="#booking"
                  onChange={(e) => setPromo({ button_url: e.target.value.trim() })}
                />
              </Field>
              <Field label="Mulai tanggal" htmlFor="promo-start" hint="kosong = mulai sekarang">
                <Input
                  id="promo-start"
                  type="date"
                  value={s.promo.starts_on ?? ""}
                  onChange={(e) => setPromo({ starts_on: e.target.value || null })}
                />
              </Field>
              <Field label="Sampai tanggal" htmlFor="promo-end" hint="kosong = tanpa batas">
                <Input
                  id="promo-end"
                  type="date"
                  value={s.promo.ends_on ?? ""}
                  onChange={(e) => setPromo({ ends_on: e.target.value || null })}
                />
              </Field>
            </div>
            <Field label="Muncul lagi setelah ditutup" htmlFor="promo-freq">
              <Select
                id="promo-freq"
                value={s.promo.frequency}
                onChange={(e) => setPromo({ frequency: e.target.value as Promo["frequency"] })}
              >
                {PROMO_FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {/* contoh tampilan */}
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Contoh tampilan</p>
            {s.promo.style === "bar" ? (
              <div
                className="relative rounded-2xl bg-pole-red px-10 py-3 text-center text-sm"
                style={{ color: "#fff" }}
              >
                <strong>{s.promo.title || "Judul promo"}</strong> {s.promo.body}
                {s.promo.button_label ? (
                  <span className="ml-2 rounded-full bg-paper px-3 py-1 text-xs text-ink">{s.promo.button_label}</span>
                ) : null}
                <X className="absolute right-3 top-1/2 size-4 -translate-y-1/2" />
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-3xl border border-line bg-ink-2">
                <span className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-black/60 text-[#fff]">
                  <X className="size-4" />
                </span>
                {s.promo.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.promo.image_url} alt="" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="pole-stripes h-3 w-full" />
                )}
                <div className="p-5">
                  <p className="font-display text-3xl uppercase leading-none text-white">
                    {s.promo.title || "Judul promo"}
                  </p>
                  {s.promo.body ? <p className="mt-2 text-sm text-zinc-300">{s.promo.body}</p> : null}
                  {s.promo.button_label ? (
                    <span className={buttonClass("primary", "sm", "mt-4")}>{s.promo.button_label}</span>
                  ) : null}
                </div>
              </div>
            )}
            {!s.promo.enabled ? (
              <p className="text-xs text-amber-400">Promo belum aktif. Centang “Tampilkan promo” di kiri.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- KONTEN */}
      {tab === "content" ? (
        <div className="max-w-4xl space-y-10">
          <section className="space-y-4">
            <h3 className="font-display text-3xl uppercase text-white">Tentang kami</h3>
            <Textarea
              aria-label="Cerita tentang barbershop"
              rows={5}
              maxLength={2000}
              value={s.about.body}
              placeholder="Ceritakan barbershop kamu: sejak kapan, gaya khas, suasana…"
              onChange={(e) => set("about", { ...s.about, body: e.target.value })}
            />
            <ImagePicker
              label="Foto"
              value={s.about.image_url}
              onChange={(v) => set("about", { ...s.about, image_url: v })}
              folder={`${folder}/site`}
            />
          </section>

          <section className="space-y-4">
            <h3 className="font-display text-3xl uppercase text-white">Galeri ({s.gallery.length}/24)</h3>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {s.gallery.map((src, i) => (
                <div key={src + i} className="relative overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="aspect-square w-full object-cover" />
                  <button
                    type="button"
                    aria-label="Hapus foto"
                    onClick={() =>
                      set(
                        "gallery",
                        s.gallery.filter((_, k) => k !== i),
                      )
                    }
                    className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/70 text-white"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
            {s.gallery.length < 24 ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className={buttonClass("outline", "sm", "cursor-pointer")}>
                  {galleryBusy ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
                  {galleryBusy ? "Mengunggah…" : "Tambah foto"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    disabled={galleryBusy}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files ?? []).slice(0, 24 - s.gallery.length);
                      e.target.value = "";
                      setGalleryError(null);
                      setGalleryBusy(true);
                      const urls: string[] = [];
                      for (const f of files) {
                        const r = await uploadImage(f, `${folder}/site`);
                        if (r.url) urls.push(r.url);
                        else setGalleryError(r.error ?? "Upload gagal.");
                      }
                      setGalleryBusy(false);
                      setS((p) => ({ ...p, gallery: [...p.gallery, ...urls].slice(0, 24) }));
                    }}
                  />
                </label>
                <GalleryUrlAdder onAdd={(u) => setS((p) => ({ ...p, gallery: [...p.gallery, u].slice(0, 24) }))} />
              </div>
            ) : null}
            {galleryError ? <p className="text-xs text-pole-red-hi">{galleryError}</p> : null}
          </section>

          <section className="space-y-4">
            <h3 className="font-display text-3xl uppercase text-white">Testimoni</h3>
            {s.testimonials.map((t, i) => (
              <div
                key={i}
                className="grid gap-3 rounded-2xl border border-line bg-ink-2 p-4 sm:grid-cols-[1fr_8rem_auto]"
              >
                <Input
                  aria-label="Nama pelanggan"
                  value={t.name}
                  maxLength={60}
                  placeholder="Nama pelanggan"
                  onChange={(e) =>
                    set(
                      "testimonials",
                      s.testimonials.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)),
                    )
                  }
                />
                <Select
                  aria-label="Bintang"
                  value={String(t.rating)}
                  onChange={(e) =>
                    set(
                      "testimonials",
                      s.testimonials.map((x, k) => (k === i ? { ...x, rating: Number(e.target.value) } : x)),
                    )
                  }
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} bintang
                    </option>
                  ))}
                </Select>
                <button
                  type="button"
                  aria-label="Hapus testimoni"
                  onClick={() =>
                    set(
                      "testimonials",
                      s.testimonials.filter((_, k) => k !== i),
                    )
                  }
                  className={buttonClass("danger", "sm")}
                >
                  <Trash2 className="size-4" />
                </button>
                <Textarea
                  aria-label="Isi testimoni"
                  className="sm:col-span-3"
                  rows={2}
                  maxLength={400}
                  value={t.text}
                  placeholder="Apa kata mereka?"
                  onChange={(e) =>
                    set(
                      "testimonials",
                      s.testimonials.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)),
                    )
                  }
                />
              </div>
            ))}
            {s.testimonials.length < 12 ? (
              <button
                type="button"
                className={buttonClass("outline", "sm")}
                onClick={() => set("testimonials", [...s.testimonials, { name: "", text: "", rating: 5 }])}
              >
                <Plus className="size-4" /> Tambah testimoni
              </button>
            ) : null}
          </section>

          <section className="space-y-4">
            <h3 className="font-display text-3xl uppercase text-white">FAQ</h3>
            {s.faq.map((f, i) => (
              <div key={i} className="space-y-3 rounded-2xl border border-line bg-ink-2 p-4">
                <div className="flex gap-3">
                  <Input
                    aria-label="Pertanyaan"
                    value={f.q}
                    maxLength={160}
                    placeholder="Pertanyaan"
                    onChange={(e) =>
                      set(
                        "faq",
                        s.faq.map((x, k) => (k === i ? { ...x, q: e.target.value } : x)),
                      )
                    }
                  />
                  <button
                    type="button"
                    aria-label="Hapus pertanyaan"
                    onClick={() =>
                      set(
                        "faq",
                        s.faq.filter((_, k) => k !== i),
                      )
                    }
                    className={buttonClass("danger", "sm")}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <Textarea
                  aria-label="Jawaban"
                  rows={2}
                  maxLength={800}
                  value={f.a}
                  placeholder="Jawaban"
                  onChange={(e) =>
                    set(
                      "faq",
                      s.faq.map((x, k) => (k === i ? { ...x, a: e.target.value } : x)),
                    )
                  }
                />
              </div>
            ))}
            {s.faq.length < 20 ? (
              <button
                type="button"
                className={buttonClass("outline", "sm")}
                onClick={() => set("faq", [...s.faq, { q: "", a: "" }])}
              >
                <Plus className="size-4" /> Tambah pertanyaan
              </button>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- SEO */}
      {tab === "seo" ? (
        <div className="grid max-w-3xl gap-5">
          <Field label="Judul di Google" htmlFor="seo-title" hint={`${s.seo.title.length}/70`}>
            <Input
              id="seo-title"
              maxLength={70}
              value={s.seo.title}
              placeholder="mis. Kings Barber — Barbershop di Bandung"
              onChange={(e) => set("seo", { ...s.seo, title: e.target.value })}
            />
          </Field>
          <Field label="Deskripsi" htmlFor="seo-desc" hint={`${s.seo.description.length}/160`}>
            <Textarea
              id="seo-desc"
              rows={3}
              maxLength={160}
              value={s.seo.description}
              onChange={(e) => set("seo", { ...s.seo, description: e.target.value })}
            />
          </Field>
          <ImagePicker
            label="Gambar saat link dibagikan (WhatsApp / Instagram)"
            value={s.seo.image_url}
            onChange={(v) => set("seo", { ...s.seo, image_url: v })}
            folder={`${folder}/site`}
          />
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- BILAH AKSI */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 backdrop-blur lg:left-64">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <p className="text-xs text-zinc-500">
            {publishedAt
              ? `Terakhir terbit ${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(publishedAt))}`
              : "Belum pernah diterbitkan (pelanggan melihat tampilan bawaan)."}{" "}
            ·{" "}
            <a href={siteUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              Lihat situs
            </a>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="intent" value="save" disabled={pending} className={buttonClass("ghost", "sm")}>
              <Save className="size-4" /> Simpan draf
            </button>
            <button
              type="submit"
              name="intent"
              value="preview"
              disabled={pending}
              className={buttonClass("outline", "sm")}
            >
              <Eye className="size-4" /> Pratinjau
            </button>
            <button
              type="submit"
              name="intent"
              value="publish"
              disabled={pending}
              className={buttonClass("success", "sm")}
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />} Terbitkan
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function ColorField({
  label,
  value,
  custom,
  onChange,
  onReset,
  testId,
}: {
  label: string;
  value: string;
  custom: boolean;
  onChange: (v: string) => void;
  onReset: () => void;
  testId?: string;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-ink-2 p-4">
      <input
        type="color"
        aria-label={label}
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="size-12 cursor-pointer rounded-xl border border-line bg-transparent"
      />
      <div className="flex-1">
        <p className="text-sm font-semibold text-white">{label}</p>
        <p className="font-mono text-xs text-zinc-500">
          {value} {custom ? "" : "· bawaan template"}
        </p>
      </div>
      {custom ? (
        <button type="button" onClick={onReset} className={buttonClass("ghost", "sm")}>
          Reset
        </button>
      ) : null}
    </div>
  );
}

function GalleryUrlAdder({ onAdd }: { onAdd: (url: string) => void }) {
  const [v, setV] = useState("");
  return (
    <div className="flex gap-2">
      <Input
        aria-label="URL foto galeri"
        data-testid="gallery-url"
        type="url"
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="atau tempel URL foto"
        className="w-64 py-2"
      />
      <button
        type="button"
        className={buttonClass("ghost", "sm")}
        onClick={() => {
          if (/^https?:\/\/\S+$/.test(v.trim())) {
            onAdd(v.trim());
            setV("");
          }
        }}
      >
        Tambah
      </button>
    </div>
  );
}
