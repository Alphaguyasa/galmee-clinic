"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultLocale, isLocale } from "@/i18n/config";
import { SERVICE_KINDS, shareOf, type DoctorRow, type ServiceKind } from "@/lib/doctor-income";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";

/** The doctors of a month with what their visits brought in, and a share worked out on the spot. The share is not saved. */
export function DoctorIncome({ rows }: { rows: (DoctorRow & { name: string })[] }) {
  const t = useTranslations("doctorIncome");
  const tk = useTranslations("services.kinds");
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : defaultLocale;
  const [kinds, setKinds] = useState<ServiceKind[]>(["consultation", "procedure"]);
  const [percent, setPercent] = useState<Record<string, string>>({});
  const money = (n: number) => formatBirr(n, locale);

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2 print:hidden">
        <legend className="mb-2 text-sm font-semibold">{t("shareOf")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {SERVICE_KINDS.map((k) => {
            const on = kinds.includes(k);
            return (
              <label key={k} className={cn("flex min-h-12 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50", on && "border-primary font-semibold")}>
                <input type="checkbox" checked={on} onChange={() => setKinds((prev) => (on ? prev.filter((x) => x !== k) : [...prev, k]))} className="size-5 shrink-0 accent-primary" />
                {tk(k)}
              </label>
            );
          })}
        </div>
      </fieldset>
      <ul className="grid gap-3">
        {rows.map((r) => {
          const id = r.doctorId ?? "none";
          const typed = percent[id] ?? "";
          const share = shareOf(r, kinds, typed);
          return (
            <li key={id} className="grid break-inside-avoid gap-2 rounded-md border bg-card p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="min-w-0 font-bold break-words">{r.name}</h2>
                <p className="num shrink-0 text-lg font-bold">{money(r.billed)}</p>
              </div>
              <p className="num text-sm text-muted-foreground">
                {[t("visits", { count: r.visits }), t("paid", { amount: money(r.paid) }), r.credit > 0 ? t("credit", { amount: money(r.credit) }) : null].filter(Boolean).join(" · ")}
              </p>
              <dl className="grid gap-1 text-sm">
                {SERVICE_KINDS.filter((k) => r.kinds[k] > 0).map((k) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt>{tk(k)}</dt>
                    <dd className="num">{money(r.kinds[k])}</dd>
                  </div>
                ))}
              </dl>
              {r.doctorId ? (
                <div className={cn("flex flex-wrap items-end justify-between gap-3 border-t pt-2", share === null && "print:hidden")}>
                  <div className="grid gap-1">
                    <Label htmlFor={`p-${id}`}>{t("percent")}</Label>
                    <Input id={`p-${id}`} value={typed} onChange={(e) => setPercent((p) => ({ ...p, [id]: e.target.value }))} inputMode="decimal" autoComplete="off" maxLength={6} aria-invalid={typed.trim() !== "" && share === null ? true : undefined} className="num h-12 w-24" />
                  </div>
                  <p aria-live="polite" className="num text-lg font-bold">
                    {share === null ? "—" : t("share", { amount: money(share) })}
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">{t("shareNote")}</p>
      <Button type="button" variant="outline" size="lg" className="print:hidden" onClick={() => window.print()}>
        <Printer aria-hidden />
        {t("print")}
      </Button>
    </div>
  );
}
