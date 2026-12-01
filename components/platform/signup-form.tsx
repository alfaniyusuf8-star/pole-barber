"use client";

import { useActionState, useState } from "react";
import { signupTenantAction, type SignupState } from "@/app/actions/platform";
import { Field, Input, Select } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/misc";
import { SubmitButton } from "@/components/ui/submit-button";

function toSlug(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 32)
    .replace(/-+$/, "");
}

export function SignupForm({ rootDomain }: { rootDomain: string | null }) {
  const [state, action] = useActionState<SignupState, FormData>(signupTenantAction, null);
  const f = state?.fields ?? {};
  const [slug, setSlug] = useState(f.slug ?? "");
  const [touched, setTouched] = useState(Boolean(f.slug));

  return (
    <form action={action} className="space-y-6" noValidate>
      {state?.error ? <FormAlert tone="error">{state.error}</FormAlert> : null}

      <fieldset className="space-y-4">
        <legend className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Barbershop</legend>
        <Field label="Nama barbershop" htmlFor="shop_name">
          <Input
            id="shop_name"
            name="shop_name"
            required
            maxLength={60}
            defaultValue={f.shop_name}
            placeholder="mis. Kings Barber"
            onChange={(e) => {
              if (!touched) setSlug(toSlug(e.target.value));
            }}
          />
        </Field>
        <Field
          label="Alamat website"
          htmlFor="slug"
          hint={rootDomain ? `${slug || "namatoko"}.${rootDomain}` : "huruf kecil, angka, tanda minus"}
        >
          <Input
            id="slug"
            name="slug"
            required
            value={slug}
            onChange={(e) => {
              setTouched(true);
              setSlug(toSlug(e.target.value));
            }}
            placeholder="kingsbarber"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kota cabang pertama" htmlFor="city">
            <Input id="city" name="city" required defaultValue={f.city} placeholder="mis. Bandung" />
          </Field>
          <Field label="Zona waktu" htmlFor="timezone">
            <Select id="timezone" name="timezone" defaultValue={f.timezone || "Asia/Jakarta"}>
              <option value="Asia/Jakarta">WIB</option>
              <option value="Asia/Makassar">WITA</option>
              <option value="Asia/Jayapura">WIT</option>
            </Select>
          </Field>
        </div>
        <Field label="Alamat cabang" htmlFor="address">
          <Input id="address" name="address" required defaultValue={f.address} placeholder="Jl. ..." />
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">Akun pemilik</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama kamu" htmlFor="full_name">
            <Input id="full_name" name="full_name" required autoComplete="name" defaultValue={f.full_name} />
          </Field>
          <Field label="No. WhatsApp" htmlFor="phone">
            <Input id="phone" name="phone" required inputMode="tel" defaultValue={f.phone} placeholder="0812…" />
          </Field>
        </div>
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" required autoComplete="email" defaultValue={f.email} />
        </Field>
        <Field label="Password" htmlFor="password" hint="minimal 8 karakter">
          <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
        </Field>
      </fieldset>

      <SubmitButton size="lg" className="w-full" pendingLabel="Menyiapkan toko…">
        Buat barbershop saya
      </SubmitButton>
      <p className="text-center text-xs text-zinc-500">
        Gratis 14 hari dengan semua fitur Pro. Tidak perlu kartu kredit.
      </p>
    </form>
  );
}
