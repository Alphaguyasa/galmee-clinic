import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { MoneySummaryCard } from "@/components/galmee/money-summary-card";
import { PrintButton } from "@/components/print-button";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { pickIncomeDay, shiftDay } from "@/lib/income";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getCashDay } from "@/server/dal/cash-day";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

/** The day's money for closing the drawer: by method and by person. Owner and manager see everyone, staff only their own. */
export default async function CashDayPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const today = clinicToday();
  const day = pickIncomeDay((await searchParams).d, today);
  const [cash, session, t, ti, tm, rawLocale] = await Promise.all([
    getCashDay(day),
    getSession(),
    getTranslations("cashDay"),
    getTranslations("income"),
    getTranslations("visit.billMethods"),
    getLocale(),
  ]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const isToday = day === today;
  const method = (key: string) => (tm.has(key as "cash") ? tm(key as "cash") : t("otherMethod"));
  const birr = (n: number) => formatBirr(n, locale);

  // Shown only when a method has old balances in it; otherwise all of it is for visits.
  const split = (l: { visits: number; repaid: number }) => (l.repaid > 0 ? `${t("forVisits")} ${birr(l.visits)} · ${t("oldBalances")} ${birr(l.repaid)}` : undefined);

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0 print:pt-12">
      <Link href={cash.mineOnly ? "/" : `/income?d=${day}`} className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        {cash.mineOnly ? t("backHome") : ti("title")}
      </Link>
      <div className="grid gap-1">
        <p className="hidden font-bold print:block">{session.tenant.name}</p>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{cash.mineOnly ? t("titleMine") : t("title")}</h1>
        {cash.mineOnly ? <p className="font-semibold">{session.profile.fullName}</p> : null}
      </div>
      <nav aria-label={ti("pickDay")} className="flex items-center justify-between gap-2 rounded-md border bg-card p-1 print:border-0 print:p-0">
        <Link href={`/income/cash?d=${shiftDay(day, -1)}`} prefetch={false} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-12 print:hidden")} aria-label={ti("previousDay")}>
          <ChevronLeft aria-hidden />
        </Link>
        <p className="text-center font-semibold">
          {formatEthiopianDate(day, locale)}
          {isToday ? <span className="block text-xs font-normal text-muted-foreground print:hidden">{ti("today")}</span> : null}
        </p>
        {isToday ? (
          <span className="size-12 print:hidden" aria-hidden />
        ) : (
          <Link href={`/income/cash?d=${shiftDay(day, 1)}`} prefetch={false} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-12 print:hidden")} aria-label={ti("nextDay")}>
            <ChevronRight aria-hidden />
          </Link>
        )}
      </nav>

      {cash.count === 0 ? (
        <EmptyState icon={Wallet} message={t("empty")} />
      ) : (
        <>
          <MoneySummaryCard label={t("drawer")} figure={birr(cash.cash)} sub={t("allMoney", { amount: birr(cash.total), count: cash.count })} tone="in" />
          <Table
            title={t("byMethod")}
            heads={[t("method"), t("total")]}
            rows={cash.methods.map((m) => ({ key: m.key, sub: split(m), cells: [method(m.key), birr(m.total)] }))}
            foot={[t("total"), birr(cash.total)]}
          />
          {cash.mineOnly ? null : (
            <Table
              title={t("byPerson")}
              heads={[t("person"), t("cashHeld"), t("total")]}
              rows={cash.people.map((p) => ({ key: p.key, cells: [cash.names.get(p.key) ?? t("noName"), birr(p.cash), birr(p.total)] }))}
              foot={[t("total"), birr(cash.cash), birr(cash.total)]}
            />
          )}
          <p className="text-sm text-muted-foreground">{t("note")}</p>
          <div className="hidden grid-cols-2 gap-8 pt-14 print:grid">
            <p className="border-t border-foreground pt-1 text-sm">{t("handedBy")}</p>
            <p className="border-t border-foreground pt-1 text-sm">{t("receivedBy")}</p>
          </div>
          <PrintButton label={t("print")} />
        </>
      )}
    </div>
  );
}

function Table({ title, heads, rows, foot }: { title: string; heads: string[]; rows: { key: string; sub?: string; cells: string[] }[]; foot: string[] }) {
  return (
    <section className="grid grid-cols-1 gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <div role="region" aria-label={title} tabIndex={0} className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              {heads.map((h, i) => (
                <th key={h} scope="col" className={cn("px-2 py-2 align-bottom font-semibold", i > 0 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b">
                <th scope="row" className="px-2 py-2.5 text-left font-medium break-words">
                  {r.cells[0]}
                  {r.sub ? <span className="num block text-xs font-normal text-muted-foreground">{r.sub}</span> : null}
                </th>
                {r.cells.slice(1).map((c, i) => (
                  <td key={i} className="num px-2 py-2.5 text-right whitespace-nowrap">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" className="px-2 py-2.5 text-left">
                {foot[0]}
              </th>
              {foot.slice(1).map((c, i) => (
                <td key={i} className="num px-2 py-2.5 text-right whitespace-nowrap">
                  {c}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
