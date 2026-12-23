import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ChevronLeft, ChevronRight, Stethoscope } from "lucide-react";
import { DoctorIncome } from "@/components/doctor-income";
import { EmptyState } from "@/components/galmee/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ETHIOPIAN_MONTHS } from "@/lib/ethiopian-date";
import { formatMonthParam, monthOf, pickMonth, shiftMonth } from "@/lib/month-report";
import { cn } from "@/lib/utils";
import { getDoctorIncome } from "@/server/dal/income";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

/** Owner and manager: one Ethiopian month, doctor by doctor. */
export default async function DoctorIncomePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const today = clinicToday();
  const month = pickMonth((await searchParams).m, today);
  const [rows, { tenant }, t, ti, rawLocale] = await Promise.all([getDoctorIncome(month), getSession(), getTranslations("doctorIncome"), getTranslations("income"), getLocale()]);
  if (!rows) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const current = monthOf(today);
  const isCurrent = month.year === current.year && month.month === current.month;
  const href = (by: number) => `/income/doctors?m=${formatMonthParam(shiftMonth(month, by))}`;
  const arrow = cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-11 print:hidden");

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <Link href={`/income/month?m=${formatMonthParam(month)}`} className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        {ti("month.title")}
      </Link>
      <div>
        <p className="hidden font-bold print:block">{tenant.name}</p>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
      </div>
      <nav aria-label={ti("month.pickMonth")} className="flex items-center justify-between gap-2 rounded-md border bg-card p-1">
        <Link href={href(-1)} prefetch={false} className={arrow} aria-label={ti("month.previousMonth")}>
          <ChevronLeft aria-hidden />
        </Link>
        <p className="text-center font-semibold">
          {ETHIOPIAN_MONTHS[locale][month.month - 1]} {month.year}
        </p>
        {isCurrent ? (
          <span className="size-11" aria-hidden />
        ) : (
          <Link href={href(1)} prefetch={false} className={arrow} aria-label={ti("month.nextMonth")}>
            <ChevronRight aria-hidden />
          </Link>
        )}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={Stethoscope} message={ti("month.empty")} />
      ) : (
        <DoctorIncome key={formatMonthParam(month)} rows={rows.map((r) => ({ ...r, name: r.name ?? t(r.doctorId ? "former" : "none") }))} />
      )}
    </div>
  );
}
