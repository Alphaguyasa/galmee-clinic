import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, Download, Users } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ETHIOPIAN_MONTHS } from "@/lib/ethiopian-date";
import { formatMonthParam, monthOf, pickMonth, shiftMonth } from "@/lib/month-report";
import { cn } from "@/lib/utils";
import { getPatientsSeen } from "@/server/dal/patients-seen";
import { clinicToday } from "@/server/dal/visits";

/** Owner and manager: how many patients came in one Ethiopian month, by age and sex, with a CSV download. */
export default async function PatientsSeenPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const today = clinicToday();
  const month = pickMonth((await searchParams).m, today);
  const [report, t, tMonth, rawLocale] = await Promise.all([
    getPatientsSeen(month),
    getTranslations("patientsSeen"),
    getTranslations("income.month"),
    getLocale(),
  ]);
  if (!report) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const isCurrent = formatMonthParam(month) === formatMonthParam(monthOf(today));
  const href = (by: number) => `/income/patients?m=${formatMonthParam(shiftMonth(month, by))}`;
  const navButton = cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-11");
  const sum = (k: "female" | "male" | "unknown" | "total") => report.rows.reduce((n, r) => n + r[k], 0);
  const noSex = sum("unknown") > 0;
  const cell = "num px-1.5 py-2 text-right";

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <Link href={`/income/month?m=${formatMonthParam(month)}`} prefetch={false} className="inline-flex h-11 items-center text-sm font-medium text-primary">
          {tMonth("title")}
        </Link>
      </div>

      <nav aria-label={tMonth("pickMonth")} className="flex items-center justify-between gap-2 rounded-md border bg-card p-1">
        <Link href={href(-1)} className={navButton} aria-label={tMonth("previousMonth")}>
          <ChevronLeft aria-hidden />
        </Link>
        <p className="text-center font-semibold">
          {ETHIOPIAN_MONTHS[locale][month.month - 1]} {month.year}
          {isCurrent ? <span className="block text-xs font-normal text-muted-foreground">{tMonth("thisMonth")}</span> : null}
        </p>
        {isCurrent ? (
          <span className="size-11" aria-hidden />
        ) : (
          <Link href={href(1)} className={navButton} aria-label={tMonth("nextMonth")}>
            <ChevronRight aria-hidden />
          </Link>
        )}
      </nav>

      {report.visits === 0 ? (
        <EmptyState icon={Users} message={t("empty")} />
      ) : (
        <>
          <dl className="grid grid-cols-3 divide-x rounded-md border bg-card">
            {(["visits", "patients", "registered"] as const).map((k) => (
              <div key={k} className="grid content-between gap-0.5 p-3">
                <dt className="text-sm text-muted-foreground">{t(k)}</dt>
                <dd className="num text-xl font-bold">{report[k]}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="by-age" className="grid gap-2">
            <h2 id="by-age" className="text-lg font-bold">
              {t("byAge")}
            </h2>
            <div className="overflow-x-auto rounded-md border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b align-bottom text-xs text-muted-foreground">
                    <th scope="col" className="py-2 pr-1.5 pl-3 text-left font-medium">{t("age")}</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-medium">{t("female")}</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-medium">{t("male")}</th>
                    {noSex ? <th scope="col" className="px-1.5 py-2 text-right font-medium">{t("unknown")}</th> : null}
                    <th scope="col" className="py-2 pr-3 pl-1.5 text-right font-medium">{t("total")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {report.rows.map((r) => (
                    <tr key={r.group}>
                      <th scope="row" className="py-2 pr-1.5 pl-3 text-left font-medium">{t(`groups.${r.group}`)}</th>
                      <td className={cell}>{r.female}</td>
                      <td className={cell}>{r.male}</td>
                      {noSex ? <td className={cell}>{r.unknown}</td> : null}
                      <td className="num py-2 pr-3 pl-1.5 text-right font-semibold">{r.total}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 font-bold">
                    <th scope="row" className="py-2 pr-1.5 pl-3 text-left">{t("total")}</th>
                    <td className={cell}>{sum("female")}</td>
                    <td className={cell}>{sum("male")}</td>
                    {noSex ? <td className={cell}>{sum("unknown")}</td> : null}
                    <td className="num py-2 pr-3 pl-1.5 text-right">{sum("total")}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <a href={`/income/patients/csv?m=${formatMonthParam(month)}`} download className={cn(buttonVariants({ variant: "outline" }), "h-11 justify-self-start")}>
            <Download aria-hidden />
            {tMonth("download")}
          </a>
        </>
      )}
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </div>
  );
}
