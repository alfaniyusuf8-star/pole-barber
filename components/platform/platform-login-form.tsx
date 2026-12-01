"use client";

import { useActionState } from "react";
import { platformSignInAction, type PlatformAuthState } from "@/app/actions/platform";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export function PlatformLoginForm({ next, notice }: { next: string; notice?: string | null }) {
  const [state, action] = useActionState<PlatformAuthState, FormData>(platformSignInAction, null);
  return (
    <form action={action} className="space-y-5" noValidate>
      {notice ? <FormAlert tone="info">{notice}</FormAlert> : null}
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.email ?? ""} />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Masuk…">
        Masuk
      </SubmitButton>
    </form>
  );
}
