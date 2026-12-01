"use client";

import { useActionState } from "react";
import { changeOwnPasswordAction, type CredentialState } from "@/app/actions/capster-accounts";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export function ChangePasswordForm() {
  const [state, action] = useActionState<CredentialState, FormData>(changeOwnPasswordAction, null);
  return (
    <form action={action} className="space-y-4" key={state?.success ? "done" : "form"}>
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      {state?.success ? <FormAlert tone="success">{state.success}</FormAlert> : null}
      <Field label="Password baru" htmlFor="cpw-new">
        <Input id="cpw-new" name="password" type="password" minLength={8} required autoComplete="new-password" />
      </Field>
      <Field label="Ulangi password baru" htmlFor="cpw-confirm">
        <Input id="cpw-confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
      </Field>
      <SubmitButton variant="outline" size="sm" pendingLabel="Menyimpan…">
        Ganti password
      </SubmitButton>
    </form>
  );
}
