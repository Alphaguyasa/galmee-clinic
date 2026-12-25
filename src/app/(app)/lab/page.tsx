import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChartColumn, ClipboardCheck, FlaskConical } from "lucide-react";
import { CardNoTab } from "@/components/card-no-tab";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListRow, ListSheet } from "@/components/galmee/list-row";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { cn } from "@/lib/utils";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { getLabQueue } from "@/server/dal/labs";
import { clinicToday } from "@/server/dal/visits";

const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Addis_Ababa" });

/** The lab bench: tests waiting for a result, oldest first. */
export default async function LabQueuePage() {
  const [roles, t, tQueue, locale] = await Promise.all([getClinicalRoles(), getTranslations("lab"), getTranslations("queue"), getLocale() as Promise<Locale>]);
  const allowed = roles.has("lab") || roles.has("doctor");
  const queue = allowed ? await getLabQueue() : [];
  const today = clinicToday();
  // A test left over from another day has that day beside it: its queue number is not one of today's.
  const askedAt = (iso: string) => {
    const at = new Date(iso);
    const day = clinicToday(at);
    return day === today ? TIME.format(at) : formatEthiopianDate(day, locale, { withEra: false });
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{allowed ? t("intro") : t("notAllowed")}</p>
      </div>
      {allowed ? (
        <div className="flex flex-wrap gap-2">
          <Link href="/lab/done" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-11 whitespace-normal")}>
            <ClipboardCheck aria-hidden />
            {t("doneTitle")}
          </Link>
          <Link href="/lab/month" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-11 whitespace-normal")}>
            <ChartColumn aria-hidden />
            {t("monthTitle")}
          </Link>
        </div>
      ) : null}

      {!allowed ? null : queue.length === 0 ? (
        <EmptyState icon={FlaskConical} message={t("empty")} />
      ) : (
        <ListSheet aria-label={t("title")}>
          {queue.map((o) => (
            <ListRow
              key={o.id}
              href={`/lab/${o.id}`}
              mark={
                <span className="num grid size-10 place-items-center rounded-md bg-primary text-lg font-bold text-primary-foreground">
                  <span className="sr-only">{tQueue("queueNo")} </span>
                  {o.queueNo ?? "–"}
                </span>
              }
              title={o.testName}
              sub={
                <span className="flex flex-wrap items-center gap-2">
                  <CardNoTab cardNo={o.patient.cardNo} label={tQueue("cardNo")} className="h-6 min-w-10 text-sm" />
                  <span className="break-words">{o.patient.fullName}</span>
                </span>
              }
              right={<span className="num text-sm text-muted-foreground">{askedAt(o.requestedAt)}</span>}
            />
          ))}
        </ListSheet>
      )}
    </div>
  );
}
