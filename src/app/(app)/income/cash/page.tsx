import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { CashDaySheet } from "@/components/galmee/cash-day-sheet";
import { PrintButton } from "@/components/print-button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { cashDayStrings } from "@/lib/galmee/cash-day";
import { pickIncomeDay, shiftDay } from "@/lib/income";
import { formatBirr } from "@/lib/money";
import { getCashDay } from "@/server/dal/cash-day";
import { listCashMoves } from "@/server/dal/cash-moves";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

/** The day's money for closing the drawer: by method and by person. Owner and manager see everyone, staff only their own. */
export default async function CashDayPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const today = clinicToday();
  const day = pickIncomeDay((await searchParams).d, today);
  const [{ cash, names, mine }, moves, { tenant }, t, ti, tm, rawLocale] = await Promise.all([
    getCashDay(day),
    listCashMoves(day, day),
    getSession(),
    getTranslations("cashDay"),
    getTranslations("income"),
    getTranslations("visit.billMethods"),
    getLocale(),
  ]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const href = (d: string) => (d === today ? "/income/cash" : `/income/cash?d=${d}`);

  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-3">
      <Link href={mine === null ? `/income?d=${day}` : "/"} className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        {mine === null ? ti("title") : t("backHome")}
      </Link>
      <CashDaySheet
        lang={locale}
        cash={cash}
        day={day}
        business={tenant.name}
        dayLabel={formatEthiopianDate(day, locale)}
        previousHref={href(shiftDay(day, -1))}
        nextHref={day === today ? null : href(shiftDay(day, 1))}
        mine={mine}
        names={names}
        moves={moves}
        movesHref="/money-out"
        methodName={(key) => (tm.has(key as "cash") ? tm(key as "cash") : null)}
        currentLabel={t("forVisits")}
        birr={(n) => formatBirr(n, locale)}
        printButton={<PrintButton label={cashDayStrings(locale).print} />}
      />
    </div>
  );
}
