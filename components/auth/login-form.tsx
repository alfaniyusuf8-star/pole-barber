"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, type AuthState } from "@/app/actions/auth";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export function LoginForm({ next, notice }: { next: string; notice?: string | null }) {
  const [state, action] = useActionState<AuthState, FormData>(signInAction, null);
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";

  return (
    <form action={action} className="space-y-5" noValidate>
      {notice ? <FormAlert tone="info">{notice}</FormAlert> : null}
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state?.fields?.email ?? ""}
          placeholder="nama@email.com"
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
        />
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Masuk…">
        Masuk
      </SubmitButton>
      <p className="text-center text-sm text-zinc-400">
        Belum punya akun?{" "}
        <Link href={registerHref} className="font-semibold text-pole-blue-hi underline-offset-4 hover:underline">
          Daftar gratis
        </Link>
      </p>
    </form>
  );
}
