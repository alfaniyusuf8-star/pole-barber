import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/format";

export type ButtonVariant =
  "primary" | "blue" | "outline" | "outline-ink" | "ghost" | "ink" | "paper" | "danger" | "success";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-display uppercase leading-none tracking-[0.06em] whitespace-nowrap select-none transition-[transform,box-shadow,background-color,color,border-color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45";

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-[15px]",
  md: "h-12 px-6 text-lg",
  lg: "h-14 px-8 text-xl",
};

// Pill-shape ala Uber. CTA penting selalu menyala (glow).
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-pole-red text-white glow-red hover:bg-[#ff3a56]",
  blue: "bg-pole-blue text-white glow-blue hover:bg-[#3b75ff]",
  outline: "border border-white/40 text-white hover:border-white hover:glow-white",
  "outline-ink": "border border-ink/50 text-ink hover:border-ink hover:bg-ink hover:text-white",
  ghost: "text-zinc-300 hover:bg-white/5 hover:text-white",
  ink: "bg-ink text-white hover:bg-black hover:glow-red",
  paper: "bg-paper text-ink hover:bg-white",
  danger: "border border-pole-red/60 text-pole-red-hi hover:bg-pole-red/10 hover:glow-red",
  success: "bg-emerald-500 text-ink glow-green hover:bg-emerald-400",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra?: string) {
  return cn(BASE, SIZES[size], VARIANTS[variant], extra);
}

type ButtonProps = ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize };

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize };

export function ButtonLink({ variant = "primary", size = "md", className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
