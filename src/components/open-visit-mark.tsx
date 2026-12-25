import Link from "next/link";
import { ClipboardList, History } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/galmee/status-badge";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import type { OpenVisit } from "@/server/dal/visits";

/**
 * In place of "add to the queue" for a patient whose visit is open: today's number, or since when an old one was never
 * closed. The old one has to be closed first, and its number says nothing about today's queue.
 */
export async function OpenVisitMark({ visit, today }: { visit: OpenVisit; today: string }) {
  const [t, locale] = await Promise.all([getTranslations("queue"), getLocale()]);
  const old = visit.visitDate < today;
  return (
    <Link href={`/visits/${visit.id}`} prefetch={false} className="inline-flex min-h-11 items-center">
      <StatusBadge tone={old ? "warn" : "sync"} icon={old ? History : ClipboardList}>
        {old ? t("notClosed", { date: formatEthiopianDate(visit.visitDate, isLocale(locale) ? locale : defaultLocale) }) : t("inQueue", { queueNo: visit.queueNo })}
      </StatusBadge>
    </Link>
  );
}
