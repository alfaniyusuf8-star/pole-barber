import type { ReactNode } from "react";
import { Eye, MessageCircle } from "lucide-react";
import { getSite } from "@/lib/site-server";
import { themeCss, waNumber } from "@/lib/site";
import { exitSitePreviewAction, publishSiteAction } from "@/app/actions/site";
import { PromoBanner } from "@/components/site/promo-banner";

/**
 * Pembungkus situs toko: variabel warna template, font, tombol WhatsApp melayang,
 * dan bilah pratinjau untuk owner yang sedang melihat draft.
 */
export async function SiteShell({ children }: { children: ReactNode }) {
  const { site, preview } = await getSite();
  const wa = waNumber(site.social.whatsapp);
  return (
    <div data-template={site.template} className="flex min-h-dvh flex-1 flex-col">
      {/* nilai warna sudah divalidasi hex di parseSite() */}
      <style dangerouslySetInnerHTML={{ __html: themeCss(site) }} />
      {site.promo.enabled ? <PromoBanner promo={site.promo} preview={preview} /> : null}
      {children}
      {site.whatsapp_float && wa ? (
        <a
          href={`https://wa.me/${wa}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat WhatsApp"
          data-testid="wa-float"
          className={`fixed right-5 z-40 grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-xl transition hover:scale-105 ${preview ? "bottom-24" : "bottom-5"}`}
        >
          <MessageCircle className="size-7" />
        </a>
      ) : null}
      {preview ? (
        <div
          role="status"
          data-testid="preview-bar"
          className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-3 border-t border-amber-500/50 bg-[#1c1404] px-4 py-3 text-sm text-amber-300"
        >
          <span className="flex items-center gap-2">
            <Eye className="size-4" /> Mode pratinjau: ini draft, pelanggan belum melihatnya.
          </span>
          <form action={publishSiteAction}>
            <input type="hidden" name="from" value="preview" />
            <button
              type="submit"
              className="rounded-full bg-emerald-500 px-4 py-1.5 font-semibold text-[#052e16] hover:bg-emerald-400"
            >
              Terbitkan
            </button>
          </form>
          <form action={exitSitePreviewAction}>
            <button type="submit" className="rounded-full border border-amber-500/50 px-4 py-1.5 hover:bg-amber-500/10">
              Kembali ke editor
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
