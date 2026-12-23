import { getLocale, getTranslations } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { monthBook } from "@/lib/month-book";
import { formatMonthParam, monthRange, pickMonth } from "@/lib/month-report";
import { buildXlsx } from "@/lib/xlsx";
import { listPayments } from "@/server/dal/cash-day";
import { getMonthlyIncome } from "@/server/dal/income";
import { clinicToday } from "@/server/dal/visits";

const KINDS = ["consultation", "lab", "procedure", "other"] as const;
const METHODS = ["cash", "telebirr"] as const;

/** The month for the accountant as an Excel file. Owner and manager only (the data calls check the role). */
export async function GET(request: Request) {
  const month = pickMonth(new URL(request.url).searchParams.get("m") ?? undefined, clinicToday());
  const { from, to } = monthRange(month);
  const [report, payments, t, tc, tKinds, tVisit, rawLocale] = await Promise.all([
    getMonthlyIncome(month),
    listPayments(from, to),
    getTranslations("income.month.book"),
    getTranslations("income.month.csv"),
    getTranslations("services.kinds"),
    getTranslations("visit.billMethods"),
    getLocale(),
  ]);
  if (!report || !payments) return new Response(null, { status: 404 });
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const sheets = monthBook(report, payments, {
    days: tc("days"), services: tc("services"), payments: t("payments"), day: tc("day"), dayEth: tc("dayEth"), visits: tc("visits"), billed: tc("billed"), credit: tc("credit"),
    fromVisits: t("fromVisits"), repaid: t("repaid"), takenIn: t("takenIn"), service: tc("service"), kind: tc("kind"), count: tc("count"), total: tc("total"),
    time: t("time"), method: t("method"), amount: t("amount"), reference: t("reference"), forWhat: t("forWhat"), by: t("by"),
    methodName: (m) => ((METHODS as readonly string[]).includes(m) ? tVisit(m as (typeof METHODS)[number]) : m),
    kindName: (k) => ((KINDS as readonly string[]).includes(k) ? tKinds(k as (typeof KINDS)[number]) : k),
    ethDay: (d) => formatEthiopianDate(d, locale, { withEra: false }),
  });
  return new Response(buildXlsx(sheets).buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="clinic-month-${formatMonthParam(month)}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
