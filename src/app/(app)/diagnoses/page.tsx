import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Download, Stethoscope } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { PrintButton } from "@/components/print-button";
import { StepNav } from "@/components/step-nav";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ETHIOPIAN_MONTHS } from "@/lib/ethiopian-date";
import { formatMonthParam, monthOf, pickMonth, shiftMonth } from "@/lib/month-report";
import { lookalikes } from "@/lib/diagnosis-report";
import { cn } from "@/lib/utils";
import { getDiagnoses } from "@/server/dal/diagnoses";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** Doctors: how often each diagnosis was written in one Ethiopian month, for the report to the health office. */
export default async function DiagnosesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const today = clinicToday();
  const month = pickMonth((await searchParams).m, today);
  const [report, { tenant }, t, ts, tMonth, rawLocale] = await Promise.all([getDiagnoses(month), getSession(), getTranslations("diagnoses"), getTranslations("patientsSeen"), getTranslations("income.month"), getLocale()]);
  if (!report) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const isCurrent = formatMonthParam(month) === formatMonthParam(monthOf(today));
  const href = (by: number) => `/diagnoses?m=${formatMonthParam(shiftMonth(month, by))}`;
  const monthName = `${ETHIOPIAN_MONTHS[locale][month.month - 1]} ${month.year}`;
  const alike = lookalikes(report.rows);
  const noSex = report.rows.some((r) => r.unknown > 0);
  const cell = "num px-1.5 py-2 text-right";

  return (
    <div className="letter-paper mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      <p className="hidden print:block">
        {tenant.name} · {monthName}
      </p>
      <StepNav
        label={tMonth("pickMonth")}
        title={monthName}
        note={isCurrent ? tMonth("thisMonth") : undefined}
        before={{ href: href(-1), label: tMonth("previousMonth") }}
        after={isCurrent ? undefined : { href: href(1), label: tMonth("nextMonth") }}
      />
      {report.written + report.missing > 0 ? (
        <dl className="grid grid-cols-2 divide-x rounded-md border bg-card">
          {(["written", "missing"] as const).map((k) => (
            <div key={k} className="grid content-between gap-0.5 p-3">
              <dt className="text-sm text-muted-foreground">{t(k)}</dt>
              <dd className="num text-xl font-bold">{report[k]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {report.rows.length === 0 ? (
        <EmptyState icon={Stethoscope} message={t("empty")} />
      ) : (
        <>
          <div role="region" aria-label={t("title")} tabIndex={0} className="relative overflow-x-auto rounded-md border bg-card focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b align-bottom text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-1.5 pl-3 text-left font-medium">{t("name")}</th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium">{ts("female")}</th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium">{ts("male")}</th>
                  {noSex ? <th scope="col" className="px-1.5 py-2 text-right font-medium">{ts("unknown")}</th> : null}
                  <th scope="col" className="py-2 pr-3 pl-1.5 text-right font-medium">{ts("total")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {report.rows.map((r) => (
                  <tr key={r.name} className="break-inside-avoid">
                    <th scope="row" className="py-2 pr-1.5 pl-3 text-left font-medium [overflow-wrap:anywhere]">{r.name}</th>
                    <td className={cell}>{r.female}</td>
                    <td className={cell}>{r.male}</td>
                    {noSex ? <td className={cell}>{r.unknown}</td> : null}
                    <td className="num py-2 pr-3 pl-1.5 text-right font-semibold">{r.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {alike.length > 0 ? (
            <section aria-labelledby="alike" className="grid gap-1 rounded-md border border-warn p-3 text-sm print:hidden">
              <h2 id="alike" className="font-semibold">{t("alike")}</h2>
              <ul>
                {alike.map((a) => (
                  <li key={a.rare} className="break-words">{t("alikeLine", { rare: a.rare, count: a.rareTotal, common: a.common })}</li>
                ))}
              </ul>
              <p className="text-muted-foreground">{t("alikeHint")}</p>
            </section>
          ) : null}
          <div className="flex flex-wrap gap-2 print:hidden">
            <a href={`/diagnoses/file?m=${formatMonthParam(month)}`} download className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-12 whitespace-normal")}>
              <Download className="shrink-0" aria-hidden />
              {t("download")}
            </a>
            <PrintButton label={t("print")} />
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </div>
  );
}
