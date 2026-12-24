import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, HeartPulse, Phone } from "lucide-react";
import { BookAppointment } from "@/components/book-appointment";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListSheet } from "@/components/galmee/list-row";
import { SendText } from "@/components/galmee/send-text";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { checkText } from "@/lib/clinic-messages";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { NOT_SEEN_DAYS, notSeen } from "@/lib/long-term";
import { cn } from "@/lib/utils";
import { listDoctors } from "@/server/dal/appointments";
import { listLongTerm } from "@/server/dal/care";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** Doctors only: patients with a long-term illness who have not been here for a while and have no appointment. */
export default async function LongTermPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [sp, roles] = await Promise.all([searchParams, getClinicalRoles()]);
  if (!roles.has("doctor")) redirect("/");
  const days = NOT_SEEN_DAYS.find((d) => String(d) === sp.days) ?? 60;
  const today = clinicToday();
  const [{ tenant, userId }, all, doctors, t, tA, rawLocale] = await Promise.all([getSession(), listLongTerm(today), listDoctors(), getTranslations("longTerm"), getTranslations("appointments"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const rows = notSeen(all, today, days);

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <Link href="/" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      <nav aria-label={t("range")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {NOT_SEEN_DAYS.map((d) => (
          <Link key={d} href={`/long-term?days=${d}`} replace prefetch={false} aria-current={d === days ? "page" : undefined} className={cn(buttonVariants({ variant: d === days ? "default" : "outline" }), "h-auto min-h-12 whitespace-normal")}>
            {t("months", { count: d / 30 })}
          </Link>
        ))}
      </nav>
      <p className="num font-semibold">{t("count", { away: rows.length, all: all.length })}</p>
      {rows.length === 0 ? (
        <EmptyState icon={HeartPulse} message={all.length === 0 ? t("nobody") : t("none")} />
      ) : (
        <ListSheet>
          {rows.map((r) => (
            <li key={r.patientId} className="grid gap-3 p-3">
              <div className="grid min-w-0 gap-0.5">
                <Link href={`/patients/${r.patientId}`} prefetch={false} className="font-semibold break-words text-primary underline-offset-4 hover:underline">
                  {r.fullName}
                </Link>
                <p className="break-words">{r.conditions.join(", ")}</p>
                <p className="num text-sm text-muted-foreground">
                  #{r.cardNo} · {r.lastVisit ? t("last", { date: formatEthiopianDate(r.lastVisit, locale) }) : t("never")}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {r.phone ? (
                  <a href={`tel:${r.phone}`} className={cn(buttonVariants({ size: "lg" }), "num")}>
                    <Phone aria-hidden />
                    <span className="sr-only">{tA("call", { name: r.fullName })}</span>
                    {r.phone}
                  </a>
                ) : (
                  <p className="flex min-h-12 items-center text-sm text-muted-foreground">{tA("noPhone")}</p>
                )}
                <div>
                  <BookAppointment patientId={r.patientId} doctors={doctors} today={today} preferredDoctor={userId} />
                </div>
              </div>
              {r.phone ? <SendText lang={locale} phone={r.phone} text={checkText(tenant.name, locale, r.cardNo)} /> : null}
            </li>
          ))}
        </ListSheet>
      )}
    </div>
  );
}
