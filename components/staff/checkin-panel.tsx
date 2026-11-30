"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, X } from "lucide-react";
import { checkinAction, type CheckinState } from "@/app/actions/staff";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

/** Tombol check-in untuk booking yang sudah ditemukan (dari QR / kode). */
export function CheckinButton({ token }: { token: string }) {
  const [state, action] = useActionState<CheckinState, FormData>(checkinAction, null);
  if (state && "ok" in state) {
    return <CheckinSuccess queue={state.queue} name={state.name} code={state.code} already={state.already} />;
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ref" value={token} />
      {state && "error" in state ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <SubmitButton variant="success" size="lg" className="w-full" pendingLabel="Check-in…">
        Check-in sekarang
      </SubmitButton>
    </form>
  );
}

export function CheckinSuccess({
  queue,
  name,
  code,
  already,
}: {
  queue: number | null;
  name: string;
  code: string;
  already: boolean;
}) {
  return (
    <div
      className="rounded-3xl border border-emerald-500/60 bg-emerald-500/10 p-6 text-center glow-green"
      role="status"
    >
      <CheckCircle2 className="mx-auto size-10 text-emerald-400" />
      <p className="mt-3 font-display text-6xl uppercase leading-none text-white" data-testid="checkin-queue">
        Antrian #{queue ?? "—"}
      </p>
      <p className="mt-2 text-emerald-200">
        {already ? "Sudah check-in" : "Check-in berhasil"} · {name} · {code}
      </p>
    </div>
  );
}

/** Input kode manual + scanner kamera (BarcodeDetector, jika browser mendukung). */
export function CheckinLookup() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setSupported("BarcodeDetector" in window), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        // @ts-expect-error BarcodeDetector belum ada di lib.dom TypeScript
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes: { rawValue: string }[] = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue;
            if (raw) {
              const url = new URL(raw, window.location.origin);
              const t = url.searchParams.get("t") ?? raw;
              stopped = true;
              router.push(`/checkin?t=${encodeURIComponent(t)}`);
              setScanning(false);
              return;
            }
          } catch {
            /* frame belum siap */
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        setScanError("Kamera tidak bisa dibuka. Izinkan akses kamera atau ketik kode manual.");
        setScanning(false);
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanning, router]);

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = code.trim().toUpperCase();
          if (v) router.push(`/checkin?t=${encodeURIComponent(v)}`);
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <Label htmlFor="checkin-code">Kode booking</Label>
          <Input
            id="checkin-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="BRB-XXXXXX"
            className="font-mono text-lg uppercase tracking-[0.18em]"
            autoCapitalize="characters"
          />
        </div>
        <button type="submit" className={buttonClass("blue", "md")}>
          Cari
        </button>
      </form>
      {supported ? (
        scanning ? (
          <div className="relative overflow-hidden rounded-3xl border border-pole-blue glow-blue">
            <video ref={videoRef} className="aspect-square w-full object-cover" muted playsInline />
            <Button
              variant="ghost"
              size="sm"
              className="absolute right-3 top-3 bg-ink/70"
              onClick={() => setScanning(false)}
            >
              <X className="size-4" /> Tutup
            </Button>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setScanning(true)}>
            <Camera className="size-4" /> Scan QR pakai kamera
          </Button>
        )
      ) : (
        <p className="text-xs text-zinc-500">
          Tip: scan QR customer pakai aplikasi kamera HP — link-nya langsung membuka halaman ini.
        </p>
      )}
      {scanError ? <FormAlert tone="error">{scanError}</FormAlert> : null}
    </div>
  );
}
