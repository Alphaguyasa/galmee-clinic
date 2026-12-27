"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { addService, editService, type ServiceFormState } from "@/actions/services";
import { BirrInput } from "@/components/galmee/birr-input";
import { steady } from "@/lib/galmee/steady";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const KINDS = ["consultation", "lab", "procedure", "other"] as const;

/** Adds one line to the clinic's price list, or changes one (`service`). */
export function ServiceForm({
  service,
  onSaved,
}: {
  service?: { id: string; name: string; kind: (typeof KINDS)[number]; price: number };
  onSaved?: () => void;
}) {
  const t = useTranslations("services");
  const [state, action, pending] = useActionState<ServiceFormState, FormData>(steady(service ? editService : addService), undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const error = state?.error;
  // Several of these can be on the page at once (one per line being changed).
  const id = (name: string) => `service-${service?.id ?? "new"}-${name}`;

  useEffect(() => {
    if (!state?.ok) return;
    if (onSaved) onSaved();
    else formRef.current?.reset();
  }, [state, onSaved]);

  return (
    <form
      ref={formRef}
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        // Not `action={...}`: React would empty the form after a refused save (a name already used, a wrong price).
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <div className="grid gap-2">
        <Label htmlFor={id("name")}>{t("name")}</Label>
        <Input
          id={id("name")}
          name="name"
          defaultValue={service?.name}
          required
          minLength={2}
          maxLength={120}
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          aria-invalid={error === "errorName" || error === "errorDuplicate" || undefined}
          aria-describedby={error ? id("error") : undefined}
        />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t("kind")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((kind, i) => (
            <label
              key={kind}
              className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 leading-snug font-medium has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input type="radio" name="kind" value={kind} defaultChecked={service ? kind === service.kind : i === 0} className="size-4 accent-primary" />
              {t(`kinds.${kind}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor={id("price")}>{t("price")}</Label>
        <BirrInput
          id={id("price")}
          name="price"
          defaultValue={service ? String(service.price) : undefined}
          required
          unitLabel={t("birr")}
          aria-invalid={error === "errorPrice" || undefined}
          aria-describedby={error ? id("error") : undefined}
        />
      </div>
      {service ? <p className="text-sm text-muted-foreground">{t("priceNote")}</p> : null}
      <p id={id("error")} role={error ? "alert" : "status"} className={error ? "text-sm font-medium text-destructive" : "text-sm text-money-in"}>
        {error ? t(error) : state?.ok ? t("added") : null}
      </p>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("saving") : t(service ? "save" : "add")}
      </Button>
    </form>
  );
}
