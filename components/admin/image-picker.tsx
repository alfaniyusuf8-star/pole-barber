"use client";

import { useId, useState } from "react";
import { ImageUp, Loader2, X } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { Input } from "@/components/ui/field";

/** Upload langsung ke bucket "media" (folder <tenant_id>/...) — versi terkontrol untuk editor. */
export async function uploadImage(file: File, folder: string): Promise<{ url?: string; error?: string }> {
  if (!file.type.startsWith("image/")) return { error: "File harus gambar." };
  if (file.size > 5 * 1024 * 1024) return { error: "Maksimal 5 MB." };
  const ext =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const supabase = getBrowserSupabase();
  const { error } = await supabase.storage.from("media").upload(path, file, {
    cacheControl: "31536000",
    contentType: file.type,
    upsert: false,
  });
  if (error) return { error: `Upload gagal: ${error.message}` };
  return { url: supabase.storage.from("media").getPublicUrl(path).data.publicUrl };
}

export function ImagePicker({
  label,
  value,
  onChange,
  folder,
  testId,
  square = false,
}: {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  folder: string;
  testId?: string;
  square?: boolean;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
        {label}
      </label>
      <div className="flex items-start gap-3">
        <div
          className={`relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-ink-3 ${square ? "size-20" : "h-20 w-32"}`}
        >
          {value ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value} alt="" className="size-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(null)}
                aria-label="Hapus gambar"
                className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/70 text-white"
              >
                <X className="size-3.5" />
              </button>
            </>
          ) : (
            <ImageUp className="size-6 text-zinc-600" />
          )}
        </div>
        <div className="flex-1 space-y-2">
          <Input
            id={id}
            data-testid={testId}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value.trim() || null)}
            placeholder="https://… atau pilih file"
            type="url"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/30 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-300 hover:border-white">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
            {busy ? "Mengunggah…" : "Pilih file"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={busy}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setError(null);
                setBusy(true);
                const r = await uploadImage(f, folder);
                setBusy(false);
                if (r.error) setError(r.error);
                else onChange(r.url!);
              }}
            />
          </label>
          {error ? <p className="text-xs text-pole-red-hi">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
