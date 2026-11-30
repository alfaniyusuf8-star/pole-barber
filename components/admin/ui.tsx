import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import type { Branch } from "@/lib/types";
import { Display, Eyebrow, FormAlert } from "@/components/ui/misc";

export function AdminHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <Eyebrow className="text-pole-red-hi">{eyebrow}</Eyebrow> : null}
        <Display as="h1" className="mt-2 text-6xl text-white">
          {title}
        </Display>
      </div>
      {children}
    </div>
  );
}

export function AdminFlash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.err === "string" ? sp.err : null;
  if (!ok && !err) return null;
  return (
    <div className="mb-6">
      <FormAlert tone={err ? "error" : "success"}>{err ?? ok}</FormAlert>
    </div>
  );
}

/** Tab cakupan cabang (super admin). */
export function BranchScopeTabs({
  path,
  branches,
  selected,
  isSuper,
  extra = {},
}: {
  path: string;
  branches: Branch[];
  selected: Branch | null;
  isSuper: boolean;
  extra?: Record<string, string | undefined>;
}) {
  if (!isSuper) {
    return (
      <p className="mb-6 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
        Cakupan: <span className="text-white">{branches[0]?.name ?? "—"}</span>
      </p>
    );
  }
  const href = (slug?: string) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(extra)) if (v) params.set(k, v);
    if (slug) params.set("branch", slug);
    const q = params.toString();
    return q ? `${path}?${q}` : path;
  };
  const pill = (label: string, active: boolean, to: string) => (
    <Link
      key={to}
      href={to}
      className={cn(
        "rounded-full border px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition",
        active
          ? "border-pole-blue bg-pole-blue text-white glow-blue"
          : "border-white/20 text-zinc-300 hover:border-white",
      )}
    >
      {label}
    </Link>
  );
  return (
    <div className="mb-6 flex flex-wrap gap-2">
      {pill("Semua cabang", !selected, href())}
      {branches.map((b) => pill(b.name, selected?.id === b.id, href(b.slug)))}
    </div>
  );
}

export function BackInput({ value }: { value: string }) {
  return <input type="hidden" name="_back" value={value} />;
}
