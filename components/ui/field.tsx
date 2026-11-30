import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";

const CONTROL =
  "w-full rounded-xl border border-line bg-ink-3 px-4 py-3 text-[15px] text-white placeholder:text-zinc-500 outline-none transition focus:border-pole-blue focus:glow-blue disabled:opacity-60";

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-3">
      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">{children}</span>
      {hint ? <span className="text-xs text-zinc-500">{hint}</span> : null}
    </label>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(CONTROL, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(CONTROL, "min-h-24 resize-y", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cn(CONTROL, "appearance-none bg-[length:12px] pr-10", className)} {...props}>
      {children}
    </select>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor} hint={hint}>
        {label}
      </Label>
      {children}
      {error ? <p className="mt-1.5 text-sm text-pole-red-hi">{error}</p> : null}
    </div>
  );
}

export function Checkbox({ label, className, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-3 text-sm text-zinc-300", className)}>
      <input
        type="checkbox"
        className="size-5 shrink-0 cursor-pointer appearance-none rounded-md border border-line bg-ink-3 transition checked:border-pole-blue checked:bg-pole-blue checked:glow-blue"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}
