import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, FlaskConical } from "lucide-react";
import { CardNoTab } from "@/components/card-no-tab";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListRow, ListSheet } from "@/components/galmee/list-row";
import { StepNav } from "@/components/step-nav";
import { defaultLocale, isLocale } from "@/i18n/config";
import { clinicClock } from "@/lib/appointments";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { pickIncomeDay, shiftDay } from "@/lib/income";
import { getLabDone } from "@/server/dal/labs";
import { clinicToday } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** Tests finished on one day; each opens its printed sheet. */
export default async function LabDonePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const today = clinicToday();
  const day = pickIncomeDay((await searchParams).d, today);
  const [rows, t, tDay, tQueue, rawLocale] = await Promise.all([getLabDone(day), getTranslations("lab"), getTranslations("income"), getTranslations("queue"), getLocale()]);
  if (!rows) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <Link href="/lab" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("doneTitle")}</h1>
        <p className="text-muted-foreground">{t("doneIntro")}</p>
      </div>
      <StepNav
        label={tDay("pickDay")}
        title={formatEthiopianDate(day, locale)}
        note={day === today ? tDay("today") : undefined}
        before={{ href: `/lab/done?d=${shiftDay(day, -1)}`, label: tDay("previousDay") }}
        after={day === today ? undefined : { href: `/lab/done?d=${shiftDay(day, 1)}`, label: tDay("nextDay") }}
      />
      {rows.length === 0 ? (
        <EmptyState icon={FlaskConical} message={t("doneEmpty")} />
      ) : (
        <ListSheet aria-label={t("doneTitle")}>
          {rows.map((o) => (
            <ListRow
              key={o.id}
              href={`/lab/${o.id}/report`}
              prefetch={false}
              title={o.testName}
              sub={
                <span className="flex flex-wrap items-center gap-2">
                  <CardNoTab cardNo={o.cardNo} label={tQueue("cardNo")} className="h-6 min-w-10 text-sm" />
                  <span className="break-words">{o.fullName}</span>
                  {o.notNormal ? <span className="font-semibold text-warn">{t("notNormal")}</span> : null}
                </span>
              }
              right={<span className="num text-sm text-muted-foreground">{clinicClock(o.completedAt)}</span>}
            />
          ))}
        </ListSheet>
      )}
    </div>
  );
}
