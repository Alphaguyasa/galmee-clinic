"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Activity, X } from "lucide-react";
import { removeVitals, saveVitals } from "@/actions/care";
import { Sheet } from "@/components/galmee/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readVitals, VITAL_FIELDS, vitalLines, wholeNumber, type VitalField, type VitalValues } from "@/lib/vitals";

export type VitalsRow = { id: string; when: string; values: VitalValues; canStrike: boolean };

/** Measurements of this visit, the last ones before it, and the form to take new ones. */
export function VisitVitals({ visitId, now, before, canTake }: { visitId: string; now: VitalsRow[]; before: VitalsRow | null; canTake: boolean }) {
  const t = useTranslations("care");
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<Partial<Record<VitalField, string>>>({});
  const [clientRef, setClientRef] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<{ text: string; field: VitalField | null } | null>(null);
  const [striking, setStriking] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const row = (r: VitalsRow) => (
    <li key={r.id} className="grid gap-1 border-b py-2 last:border-b-0">
      <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span className="num">{r.when}</span>
        {r.canStrike ? (
          striking === r.id ? (
            <span className="flex gap-2">
              <Button
                type="button" size="sm" variant="destructive" className="h-11" disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await removeVitals(r.id).catch(() => ({ ok: false, code: "generic" }) as const);
                    if (res.ok) setStriking(null);
                    else setError({ text: t(`errors.${res.code}`), field: null });
                  })
                }
              >
                {t("strikeYes")}
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-11" onClick={() => setStriking(null)}>
                {t("keep")}
              </Button>
            </span>
          ) : (
            <button type="button" aria-label={t("strike", { when: r.when })} onClick={() => setStriking(r.id)} className="grid size-11 place-items-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <X className="size-4" aria-hidden />
            </button>
          )
        ) : null}
      </span>
      <dl className="flex flex-wrap gap-x-5 gap-y-1">
        {vitalLines(r.values).map((l) => (
          <div key={l.key} className="flex items-baseline gap-1.5">
            <dt className="text-sm text-muted-foreground">{t(`short.${l.key}`)}</dt>
            <dd className="num font-bold whitespace-nowrap">{l.value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );

  return (
    <div className="grid gap-3">
      {now.length > 0 ? <ul>{now.map(row)}</ul> : <p className="text-sm text-muted-foreground">{t("noVitals")}</p>}
      {before ? (
        <div className="grid gap-1 rounded-md bg-band px-3 py-1">
          <p className="pt-2 text-sm font-semibold">{t("before")}</p>
          <ul>{row(before)}</ul>
        </div>
      ) : null}
      {error && !open ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error.text}
        </p>
      ) : null}
      {canTake ? (
        <Button
          type="button" variant="outline" className="h-12 w-full"
          onClick={() => {
            setTyped({});
            setError(null);
            setClientRef(crypto.randomUUID());
            setOpen(true);
          }}
        >
          <Activity aria-hidden />
          {t("take")}
        </Button>
      ) : null}

      <Sheet open={open} onClose={() => setOpen(false)} title={t("take")} closeLabel={t("close")}>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const read = readVitals(typed);
            if (!read.ok) {
              setError({ text: t(`errors.${read.error}`, { field: read.field ? t(`fields.${read.field}`) : "" }), field: read.field });
              if (read.field) document.getElementById(`v-${read.field}`)?.focus();
              return;
            }
            start(async () => {
              setError(null);
              const r = await saveVitals({ visitId, clientRef, typed }).catch(() => ({ ok: false, code: "generic" }) as const);
              if (r.ok) setOpen(false);
              else setError({ text: t(`errors.${r.code}`), field: null });
            });
          }}
        >
          <div className="grid grid-cols-2 items-end gap-3">
            {VITAL_FIELDS.map((f) => (
              <div key={f} className="grid gap-1.5">
                <Label htmlFor={`v-${f}`}>{t(`fields.${f}`)}</Label>
                <Input
                  id={`v-${f}`}
                  value={typed[f] ?? ""}
                  onChange={(e) => setTyped((v) => ({ ...v, [f]: e.target.value }))}
                  inputMode={wholeNumber(f) ? "numeric" : "decimal"}
                  autoComplete="off"
                  maxLength={6}
                  aria-invalid={error?.field === f || undefined}
                  className="num h-12"
                />
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t("takeHint")}</p>
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error.text}
            </p>
          ) : null}
          <Button type="submit" className="h-12" disabled={pending}>
            {t("save")}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
