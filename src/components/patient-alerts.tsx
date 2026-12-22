"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { HeartPulse, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { removeAlert, saveAlert } from "@/actions/care";
import { Sheet } from "@/components/galmee/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PatientAlert } from "@/lib/vitals";

/** Allergies in red and long-term illness, on the card and on every visit. Doctors add and end them. */
export function PatientAlerts({ patientId, alerts, canEdit }: { patientId: string; alerts: PatientAlert[]; canEdit: boolean }) {
  const t = useTranslations("care");
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"allergy" | "condition">("allergy");
  const [label, setLabel] = useState("");
  const [detail, setDetail] = useState("");
  const [ending, setEnding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const allergies = alerts.filter((a) => a.kind === "allergy");
  const conditions = alerts.filter((a) => a.kind === "condition");
  const noneKnown = alerts.some((a) => a.kind === "none_known");

  const add = (k: "allergy" | "condition" | "none_known") =>
    start(async () => {
      setError(null);
      const r = await saveAlert({ patientId, kind: k, label: k === "none_known" ? "" : label, detail: k === "none_known" ? "" : detail }).catch(() => ({ ok: false, code: "generic" }) as const);
      if (!r.ok) return setError(t(`errors.${r.code}`));
      setLabel("");
      setDetail("");
      setOpen(false);
    });
  const end = (id: string) =>
    start(async () => {
      setError(null);
      const r = await removeAlert(id).catch(() => ({ ok: false, code: "generic" }) as const);
      if (r.ok) setEnding(null);
      else setError(t(`errors.${r.code}`));
    });

  const row = (a: PatientAlert) => (
    <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-3">
      <span className="min-w-0 break-words">
        <span className="font-bold">{a.label}</span>
        {a.detail ? <span> · {a.detail}</span> : null}
      </span>
      {canEdit ? (
        ending === a.id ? (
          <span className="flex gap-2">
            <Button type="button" size="sm" variant="destructive" className="h-11" disabled={pending} onClick={() => end(a.id)}>
              {t("endYes")}
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-11" onClick={() => setEnding(null)}>
              {t("keep")}
            </Button>
          </span>
        ) : (
          <button type="button" aria-label={t("end", { name: a.label })} onClick={() => setEnding(a.id)} className="grid size-11 place-items-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <X className="size-4" aria-hidden />
          </button>
        )
      ) : null}
    </li>
  );

  return (
    <section aria-label={t("alertsTitle")} className="grid gap-3">
      {allergies.length > 0 ? (
        <div className="grid gap-1 rounded-md border-2 border-destructive p-3">
          <p className="flex items-center gap-2 font-bold text-destructive">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            {t("allergies")}
          </p>
          <ul className="grid gap-1">{allergies.map(row)}</ul>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-sm">
          {noneKnown ? <ShieldCheck className="size-4 shrink-0 text-money-in" aria-hidden /> : <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />}
          {t(noneKnown ? "noneKnown" : "notAsked")}
        </p>
      )}
      {conditions.length > 0 ? (
        <div className="grid gap-1 rounded-md border bg-card p-3">
          <p className="flex items-center gap-2 font-semibold">
            <HeartPulse className="size-5 shrink-0 text-primary" aria-hidden />
            {t("conditions")}
          </p>
          <ul className="grid gap-1">{conditions.map(row)}</ul>
        </div>
      ) : null}
      {error && !open ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-12" onClick={() => { setError(null); setOpen(true); }}>
            {t("add")}
          </Button>
          {allergies.length === 0 && !noneKnown ? (
            <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal" disabled={pending} onClick={() => add("none_known")}>
              {t("askedNone")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <Sheet open={open} onClose={() => setOpen(false)} title={t("add")} closeLabel={t("close")}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            add(kind);
          }}
        >
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">{t("alertsTitle")}</legend>
            {(["allergy", "condition"] as const).map((k) => (
              <label key={k} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 font-medium has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input type="radio" name="alert-kind" checked={kind === k} onChange={() => setKind(k)} className="size-4 shrink-0 accent-primary" />
                {t(k)}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor="alert-label">{t(kind === "allergy" ? "allergyTo" : "conditionName")}</Label>
            <Input id="alert-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} autoComplete="off" required className="h-12" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="alert-detail">{t(kind === "allergy" ? "reaction" : "conditionDetail")}</Label>
            <Input id="alert-detail" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={200} autoComplete="off" className="h-12" />
          </div>
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-12" disabled={pending || label.trim().length < 2}>
            {t("save")}
          </Button>
        </form>
      </Sheet>
    </section>
  );
}
