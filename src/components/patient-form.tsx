"use client";

import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { addPatient, editPatient, type PatientFormState } from "@/actions/patients";
import { CardNoTab } from "@/components/card-no-tab";
import { ClientRefInput } from "@/components/galmee/client-ref-input";
import { steady } from "@/lib/galmee/steady";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type PatientFormValues = { id: string; fullName: string; phone: string; sex: "female" | "male" | null; age: string; address: string };

/**
 * Register a patient, or correct one (`patient`). The client reference makes a double tap create one
 * patient, not two.
 */
export function PatientForm({ patient }: { patient?: PatientFormValues }) {
  const t = useTranslations("patients");
  const [clientRef] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState<PatientFormState, FormData>(steady(patient ? editPatient : addPatient), undefined);
  const error = state?.error;
  const same = state?.same;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={(e) => {
        // Not `action={...}`: React would empty the form after a refused save (a wrong phone, no connection).
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <ClientRefInput value={clientRef} />
      {patient ? <input type="hidden" name="patientId" value={patient.id} /> : null}
      <div className="grid gap-2">
        <Label htmlFor="fullName">{t("fullName")}</Label>
        <Input
          id="fullName"
          name="fullName"
          defaultValue={patient?.fullName}
          required
          minLength={2}
          maxLength={120}
          autoComplete="off"
          aria-invalid={error === "errorName" || undefined}
          aria-describedby={error === "errorName" ? "form-error" : undefined}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="phone">
          {t("phone")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
        </Label>
        <Input
          id="phone"
          name="phone"
          defaultValue={patient?.phone}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="09…"
          aria-invalid={error === "errorPhone" || undefined}
          aria-describedby={error === "errorPhone" ? "form-error" : undefined}
        />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">
          {t("sex")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {(["female", "male"] as const).map((sex) => (
            <label
              key={sex}
              className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border bg-card font-medium has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input type="radio" name="sex" value={sex} defaultChecked={patient?.sex === sex} className="size-4 accent-primary" />
              {t(sex)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="age">
          {t("age")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
        </Label>
        <Input
          id="age"
          name="age"
          defaultValue={patient?.age}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={3}
          autoComplete="off"
          className="num max-w-32"
          aria-invalid={error === "errorAge" || undefined}
          aria-describedby={error === "errorAge" ? "form-error" : undefined}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="address">
          {t("address")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
        </Label>
        <Input id="address" name="address" defaultValue={patient?.address} maxLength={200} autoComplete="off" />
      </div>
      {error ? (
        <p id="form-error" role="alert" className="text-sm font-medium text-destructive">
          {t(error === "errorGeneric" && patient ? "errorEdit" : error)}
        </p>
      ) : null}
      {same ? (
        <div role="alert" className="grid gap-3 rounded-md border border-warning p-3">
          <input type="hidden" name="sameKey" value={same.key} />
          <p className="font-semibold">{t("sameTitle")}</p>
          <ul className="grid gap-1">
            {same.patients.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/patients/${p.id}`}
                  prefetch={false}
                  className="flex min-h-11 flex-wrap items-center gap-x-2 font-medium text-primary underline-offset-4 hover:underline"
                >
                  <CardNoTab cardNo={p.cardNo} label={t("cardNo")} className="h-6 min-w-10 text-sm" />
                  <span className="break-words">{p.fullName}</span>
                  {p.phone ? <span className="num text-sm text-muted-foreground">{p.phone}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{t("sameHint")}</p>
        </div>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("saving") : t(patient ? "save" : same ? "registerAnyway" : "register")}
      </Button>
    </form>
  );
}
