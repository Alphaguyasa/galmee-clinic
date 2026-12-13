import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Eye } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { getCardAccess } from "@/server/dal/card-access";

function when(iso: string, locale: Locale): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date(iso));
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Addis_Ababa", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return `${formatEthiopianDate(day, locale, { withEra: false })} ${time}`;
}

/**
 * Who opened patient cards this past week, per staff member (owner and manager only). Every
 * opening of a card is logged; this is where the owner checks that nobody reads records they
 * have no reason to.
 */
export default async function AccessPage() {
  const [data, rawLocale, t, tRoles] = await Promise.all([getCardAccess(), getLocale(), getTranslations("access"), getTranslations("roles")]);
  if (!data) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 *:min-w-0">
      <Link href="/staff" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("intro", { since: when(data.since, locale) })}</p>
      </div>

      {data.staff.length === 0 ? (
        <EmptyState icon={Eye} message={t("empty")} />
      ) : (
        <ul className="grid gap-3">
          {data.staff.map((s) => (
            <li key={s.userId} className="grid gap-3 rounded-md border bg-card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold break-words">{s.fullName ?? t("formerStaff")}</span>
                {s.role === "owner" || s.role === "manager" || s.role === "staff" ? (
                  <span className="text-sm text-muted-foreground">{tRoles(s.role)}</span>
                ) : null}
              </div>
              <dl className="grid grid-cols-2 divide-x rounded-md border text-center">
                <div className="grid gap-0.5 px-2 py-2">
                  <dt className="text-xs text-muted-foreground">{t("openings")}</dt>
                  <dd className="num text-xl font-bold">{s.openings}</dd>
                </div>
                <div className="grid gap-0.5 px-2 py-2">
                  <dt className="text-xs text-muted-foreground">{t("patients")}</dt>
                  <dd className="num text-xl font-bold">{s.patients}</dd>
                </div>
              </dl>
              <div className="grid gap-1">
                <p className="text-sm font-medium">{t("recent")}</p>
                <ul className="grid gap-1 text-sm">
                  {s.recent.map((r) => (
                    <li key={r.patientId} className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="min-w-0 break-words">
                        {r.fullName ?? <span className="text-muted-foreground">{t("removedPatient")}</span>}
                        {r.cardNo !== null ? <span className="num text-muted-foreground"> · {r.cardNo}</span> : null}
                      </span>
                      <span className="num text-muted-foreground">{when(r.at, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.capped ? <p className="text-sm text-muted-foreground">{t("capped", { count: data.total })}</p> : null}
      <p className="text-sm text-muted-foreground">{t("note")}</p>
    </div>
  );
}
