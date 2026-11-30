"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUpAction, type AuthState } from "@/app/actions/auth";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export function RegisterForm({ next, referral }: { next: string; referral: string }) {
  const [state, action] = useActionState<AuthState, FormData>(signUpAction, null);
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  if (state?.success) {
    return (
      <div className="space-y-5">
        <FormAlert tone="success">{state.success}</FormAlert>
        <Link href={loginHref} className="block text-center text-sm font-semibold text-pole-blue-hi hover:underline">
          Sudah konfirmasi? Masuk di sini
        </Link>
      </div>
    );
  }

  const f = state?.fields;
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="Nama lengkap" htmlFor="full_name">
        <Input
          id="full_name"
          name="full_name"
          autoComplete="name"
          required
          defaultValue={f?.full_name ?? ""}
          placeholder="Raka Pratama"
        />
      </Field>
      <Field label="Nomor HP / WhatsApp" htmlFor="phone" hint="untuk konfirmasi & poin walk-in">
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          defaultValue={f?.phone ?? ""}
          placeholder="0812 3456 7890"
        />
      </Field>
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={f?.email ?? ""}
          placeholder="nama@email.com"
        />
      </Field>
      <Field label="Password" htmlFor="password" hint="min. 8 karakter">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Kode referral" htmlFor="referral_code" hint="opsional">
        <Input
          id="referral_code"
          name="referral_code"
          defaultValue={f?.referral_code ?? referral}
          placeholder="MIS. K7M2QXA"
          className="font-mono uppercase tracking-widest"
          autoCapitalize="characters"
        />
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Mendaftar…">
        Buat akun
      </SubmitButton>
      <p className="text-center text-sm text-zinc-400">
        Sudah punya akun?{" "}
        <Link href={loginHref} className="font-semibold text-pole-blue-hi underline-offset-4 hover:underline">
          Masuk
        </Link>
      </p>
    </form>
  );
}
