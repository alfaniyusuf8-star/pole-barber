"use client";

import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, ImageUp, Loader2, Plus, Rocket, Save, Trash2 } from "lucide-react";
import { siteEditorAction, type SiteEditorState } from "@/app/actions/site";
import {
  DEFAULT_HERO,
  SECTION_META,
  TEMPLATES,
  TEMPLATE_ACCENTS,
  parseHeroTitle,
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
  { id: "sections", label: "Susunan" },
  { id: "content", label: "Konten" },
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
            <Field label="Tulisan tombol" htmlFor="hero-cta">
              <Input
                id="hero-cta"
                maxLength={30}
                value={s.hero.cta_label}
                placeholder={DEFAULT_HERO.cta_label}
                onChange={(e) => set("hero", { ...s.hero, cta_label: e.target.value })}
              />
            </Field>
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
            Nyalakan / matikan bagian halaman, ubah urutan, dan ganti judulnya. Kosongkan judul untuk memakai bawaan.
          </p>
          {s.sections.map((sec, i) => (
            <div
              key={sec.id}
              data-section-row={sec.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-2xl border bg-ink-2 p-3",
                sec.visible ? "border-line" : "border-line opacity-60",
              )}
            >
              <input
                type="checkbox"
                aria-label={`Tampilkan ${SECTION_META[sec.id].label}`}
                checked={sec.visible}
                onChange={(e) =>
                  set(
                    "sections",
                    s.sections.map((x) => (x.id === sec.id ? { ...x, visible: e.target.checked } : x)),
                  )
                }
                className="size-5 accent-[var(--color-pole-blue)]"
              />
              <span className="w-40 shrink-0 text-sm font-semibold text-white">{SECTION_META[sec.id].label}</span>
              <Input
                aria-label={`Judul ${SECTION_META[sec.id].label}`}
                className="min-w-40 flex-1 py-2"
                value={sec.title ?? ""}
                maxLength={80}
                placeholder={SECTION_META[sec.id].title}
                onChange={(e) =>
                  set(
                    "sections",
                    s.sections.map((x) => (x.id === sec.id ? { ...x, title: e.target.value || undefined } : x)),
                  )
                }
              />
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
          ))}
          <p className="text-xs text-zinc-500">
            Tentang kami, Galeri, Testimoni, dan FAQ baru tampil kalau isinya sudah diisi di tab Konten.
          </p>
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
