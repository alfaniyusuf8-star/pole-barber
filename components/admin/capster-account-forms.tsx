"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import {
  createCapsterAccountAction,
  resetCapsterPasswordAction,
  type CredentialState,
} from "@/app/actions/capster-accounts";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

/** Kredensial hanya tampil sekali (tidak disimpan di URL / log). */
function Credentials({ state }: { state: NonNullable<CredentialState> }) {
  const router = useRouter();
  if (!state.password) return null;
  const text = `Login: ${state.email}\nPassword: ${state.password}`;
  return (
    <div
      className="space-y-3 rounded-2xl border border-emerald-500/45 bg-emerald-500/10 p-4"
      data-testid="capster-credentials"
    >
      <p className="text-sm text-emerald-300">{state.success}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-sm">
        <dt className="text-zinc-400">Email</dt>
        <dd className="break-all text-white" data-testid="cred-email">
          {state.email}
        </dd>
        <dt className="text-zinc-400">Password</dt>
        <dd className="text-white" data-testid="cred-password">
          {state.password}
        </dd>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <CopyButton text={text} label="Salin login" />
        <button
          type="button"
          onClick={() => router.refresh()}
          className="font-mono text-xs uppercase tracking-[0.16em] text-zinc-300 underline-offset-4 hover:underline"
        >
          Selesai
        </button>
        <p className="text-xs text-zinc-400">
          Berikan ke capster, lalu minta dia ganti password di menu Akun. Password ini tidak ditampilkan lagi.
        </p>
      </div>
    </div>
  );
}

export function CreateCapsterAccountForm({ capsterId }: { capsterId: string }) {
  const [state, action] = useActionState<CredentialState, FormData>(createCapsterAccountAction, null);
  if (state?.password) return <Credentials state={state} />;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="capster_id" value={capsterId} />
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <Field label="Email login" htmlFor={`ce-${capsterId}`}>
        <Input id={`ce-${capsterId}`} name="email" type="email" required placeholder="nama.capster@email.com" />
      </Field>
      <Field label="Password sementara" htmlFor={`cp-${capsterId}`} hint="kosongkan = dibuat otomatis">
        <Input id={`cp-${capsterId}`} name="password" type="text" minLength={8} autoComplete="off" />
      </Field>
      <SubmitButton size="sm" pendingLabel="Membuat akun…">
        <KeyRound className="size-4" /> Buat akun capster
      </SubmitButton>
    </form>
  );
}

export function ResetCapsterPasswordForm({ capsterId }: { capsterId: string }) {
  const [state, action] = useActionState<CredentialState, FormData>(resetCapsterPasswordAction, null);
  if (state?.password) return <Credentials state={state} />;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="capster_id" value={capsterId} />
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}
      <SubmitButton variant="outline" size="sm" pendingLabel="Mereset…">
        <KeyRound className="size-4" /> Reset password
      </SubmitButton>
    </form>
  );
}
