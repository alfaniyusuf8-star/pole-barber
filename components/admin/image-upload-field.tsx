"use client";

import { useId, useState } from "react";
import { ImageUp, Loader2 } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { Input, Label } from "@/components/ui/field";

/**
 * Upload langsung dari browser ke Supabase Storage (bucket publik "media").
 * Policy storage hanya mengizinkan admin toko pemilik folder "<tenant_id>/..."
 * -> aman tanpa service role di client,
 * dan tidak terkena batas ukuran body Server Action / Vercel.
 */
export function ImageUploadField({
  name,
  defaultValue,
  folder,
}: {
  name: string;
  defaultValue?: string | null;
  folder: string;
}) {
  const inputId = useId();
  const [url, setUrl] = useState(defaultValue ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("File harus gambar.");
    if (file.size > 5 * 1024 * 1024) return setError("Maksimal 5 MB.");
    setUploading(true);
    const ext =
      file.name
        .split(".")
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const supabase = getBrowserSupabase();
    const { error: upErr } = await supabase.storage.from("media").upload(path, file, {
      cacheControl: "31536000",
      contentType: file.type,
      upsert: false,
    });
    setUploading(false);
    if (upErr) return setError(`Upload gagal: ${upErr.message}`);
    setUrl(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId} hint="upload atau tempel URL">
        Foto
      </Label>
      <div className="flex items-start gap-3">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-ink-3">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="size-full object-cover" />
          ) : (
            <ImageUp className="size-6 text-zinc-600" />
          )}
        </div>
        <div className="flex-1 space-y-2">
          <Input
            id={inputId}
            name={name}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            type="url"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/30 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-300 hover:border-white">
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
            {uploading ? "Mengunggah…" : "Pilih file"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
                e.target.value = "";
              }}
            />
          </label>
          {error ? <p className="text-xs text-pole-red-hi">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
