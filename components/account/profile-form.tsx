"use client";

import { useActionState } from "react";
import { updateProfileAction, type FormState } from "@/app/actions/customer";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

export function ProfileForm({ fullName, phone, email }: { fullName: string; phone: string; email: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfileAction, null);
  return (
    <form action={action} className="space-y-4">
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      {state?.success ? <FormAlert tone="success">{state.success}</FormAlert> : null}
      <Field label="Email" htmlFor="pf-email">
        <Input id="pf-email" value={email} disabled readOnly />
      </Field>
      <Field label="Nama" htmlFor="pf-name">
        <Input id="pf-name" name="full_name" defaultValue={fullName} required />
      </Field>
      <Field label="Nomor HP" htmlFor="pf-phone" hint="dipakai untuk menautkan poin walk-in">
        <Input id="pf-phone" name="phone" type="tel" defaultValue={phone} />
      </Field>
      <SubmitButton variant="outline" size="sm" pendingLabel="Menyimpan…">
        Simpan profil
      </SubmitButton>
    </form>
  );
}
