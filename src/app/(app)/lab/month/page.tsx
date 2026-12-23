import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Download, FlaskConical } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { PrintButton } from "@/components/print-button";
import { StepNav } from "@/components/step-nav";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ETHIOPIAN_MONTHS } from "@/lib/ethiopian-date";
import { formatMonthParam, monthOf, pickMonth, shiftMonth } from "@/lib/month-report";
import { cn } from "@/lib/utils";
import { getLabMonth } from "@/server/dal/labs";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** The laboratory's Ethiopian month for the report to the health office. */
export default async function LabMonthPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const today = clinicToday();
  const month = pickMonth((await searchParams).m, today);
  const [rows, { tenant }, t, tMonth, rawLocale] = await Promise.all([getLabMonth(month), getSession(), getTranslations("lab"), getTranslations("income.month"), getLocale()]);
  if (!rows) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const isCurrent = formatMonthParam(month) === formatMonthParam(monthOf(today));
  const href = (by: number) => `/lab/month?m=${formatMonthParam(shiftMonth(month, by))}`;
  const monthName = `${ETHIOPIAN_MONTHS[locale][month.month - 1]} ${month.year}`;
  const words = rows.filter((r) => r.words.length > 0);
  const head = "px-1.5 py-2 text-right font-medium";
  const cell = "num px-1.5 py-2 text-right";

  return (
    <div className="letter-paper mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <Link href="/lab" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("monthTitle")}</h1>
        <p className="text-muted-foreground print:hidden">{t("monthIntro")}</p>
        <p className="hidden print:block">
          {tenant.name} · {monthName}
        </p>
      </div>
      <StepNav
        label={tMonth("pickMonth")}
        title={monthName}
        note={isCurrent ? tMonth("thisMonth") : undefined}
        before={{ href: href(-1), label: tMonth("previousMonth") }}
        after={isCurrent ? undefined : { href: href(1), label: tMonth("nextMonth") }}
      />
      {rows.length === 0 ? (
        <EmptyState icon={FlaskConical} message={t("monthEmpty")} />
      ) : (
        <>
          <div role="region" aria-label={t("monthTitle")} tabIndex={0} className="relative overflow-x-auto rounded-md border bg-card focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b align-bottom text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-1.5 pl-3 text-left font-medium">{t("test")}</th>
                  <th scope="col" className={head}>{t("done")}</th>
                  <th scope="col" className={head}>{t("stillWaiting")}</th>
                  <th scope="col" className={cn(head, "pr-3")}>{t("notNormal")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.name} className="break-inside-avoid">
                    <th scope="row" className="py-2 pr-1.5 pl-3 text-left font-medium [overflow-wrap:anywhere]">{r.name}</th>
                    <td className={cn(cell, "font-semibold")}>{r.done}</td>
                    <td className={cell}>{r.waiting}</td>
                    <td className={cn(cell, "pr-3")}>{r.flagged}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {words.length > 0 ? (
            <section aria-labelledby="words" className="grid gap-3">
              <h2 id="words" className="text-lg font-bold">
                {t("wordsTitle")}
              </h2>
              {words.map((r) => (
                <div key={r.name} className="grid break-inside-avoid gap-2 rounded-md border bg-card p-3">
                  <h3 className="font-semibold break-words">{r.name}</h3>
                  {r.words.map((w) => (
                    <div key={w.analyte} className="grid gap-1">
                      <p className="text-sm break-words text-muted-foreground">{w.analyte}</p>
                      <ul className="grid gap-1 text-sm">
                        {w.values.map((v) => (
                          <li key={v.value} className="flex justify-between gap-3">
                            <span className="min-w-0 break-words">{v.value}</span>
                            <span className="num font-semibold">{v.count}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          ) : null}
          <div className="flex flex-wrap gap-2 print:hidden">
            <a href={`/lab/month/file?m=${formatMonthParam(month)}`} download className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-12 whitespace-normal")}>
              <Download className="shrink-0" aria-hidden />
              {t("download")}
            </a>
            <PrintButton label={t("printMonth")} />
          </div>
        </>
      )}
    </div>
  );
}
