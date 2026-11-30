"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";

export function CopyButton({
  text,
  label = "Salin",
  variant = "outline",
  className,
}: {
  text: string;
  label?: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass(variant, "sm", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        } catch {
          window.prompt("Salin manual:", text);
        }
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? "Tersalin" : label}
    </button>
  );
}
