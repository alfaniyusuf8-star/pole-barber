"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="font-display text-7xl uppercase leading-none text-white">
        Gunting <span className="text-pole-red">macet.</span>
      </p>
      <p className="max-w-md text-zinc-400">
        Terjadi kesalahan saat memuat halaman. Coba lagi — kalau masih gagal, hubungi admin cabang.
        {error.digest ? <span className="mt-2 block font-mono text-xs text-zinc-600">ref: {error.digest}</span> : null}
      </p>
      <Button onClick={reset} size="lg">
        Coba lagi
      </Button>
    </main>
  );
}
