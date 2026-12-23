import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, CalendarCheck, MessageSquareText, Phone } from "lucide-react";
import { BookAppointment } from "@/components/book-appointment";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListSheet } from "@/components/galmee/list-row";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { clinicClock, clinicDayOf } from "@/lib/appointments";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { MISSED_DAYS } from "@/lib/missed";
import { cn } from "@/lib/utils";
import { listDoctors, listMissed } from "@/server/dal/appointments";
import { isFrontDesk } from "@/server/dal/clinical-roles";
import { clinicToday } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** Patients who did not come to their appointment and have not been here since: call them, or give a new time. */
export default async function MissedAppointmentsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const asked = Number((await searchParams).days);
  const days = MISSED_DAYS.find((d) => d === asked) ?? 30;
  const today = clinicToday();
  const [rows, doctors, office, t, rawLocale] = await Promise.all([listMissed(days, today), listDoctors(), isFrontDesk(), getTranslations("appointments"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const names = new Map(doctors.map((d) => [d.userId, d.fullName]));

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <Link href="/appointments" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("title")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("missed")}</h1>
        <p className="text-muted-foreground">{t("missedIntro")}</p>
      </div>
      <nav aria-label={t("missedRange")} className="grid grid-cols-3 gap-2">
        {MISSED_DAYS.map((d) => (
          <Link key={d} href={`/appointments/missed?days=${d}`} aria-current={d === days ? "page" : undefined} className={cn(buttonVariants({ variant: d === days ? "default" : "outline" }), "h-auto min-h-12 whitespace-normal")}>
            {t("lastDays", { days: d })}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={CalendarCheck} message={t("missedNone")} />
      ) : (
        <>
          <p className="font-semibold">{t("missedCount", { count: rows.length })}</p>
          {office ? (
            <Link href="/messages?about=missed" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-12 whitespace-normal")}>
              <MessageSquareText className="shrink-0" aria-hidden />
              {t("ownPhone")}
            </Link>
          ) : null}
          <ListSheet>
            {rows.map((r) => (
              <li key={r.id} className="grid gap-3 p-3">
                <div className="grid min-w-0 gap-0.5">
                  <Link href={`/patients/${r.patientId}`} prefetch={false} className="font-semibold break-words text-primary underline-offset-4 hover:underline">
                    {r.fullName}
                  </Link>
                  <p className="num text-sm text-muted-foreground">
                    #{r.cardNo} · {formatEthiopianDate(clinicDayOf(r.startsAt), locale)} {clinicClock(r.startsAt)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[names.has(r.doctorId) ? t("withDoctor", { name: names.get(r.doctorId)! }) : null, r.times > 1 ? t("missedTimes", { count: r.times }) : null].filter(Boolean).join(" · ")}
                  </p>
                  {r.note ? <p className="text-sm break-words">{r.note}</p> : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {r.phone ? (
                    <a href={`tel:${r.phone}`} className={cn(buttonVariants({ size: "lg" }), "num")}>
                      <Phone aria-hidden />
                      <span className="sr-only">{t("call", { name: r.fullName })}</span>
                      {r.phone}
                    </a>
                  ) : (
                    <p className="flex min-h-12 items-center text-sm text-muted-foreground">{t("noPhone")}</p>
                  )}
                  <div>
                    <BookAppointment patientId={r.patientId} doctors={doctors} today={today} preferredDoctor={r.doctorId} />
                  </div>
                </div>
              </li>
            ))}
          </ListSheet>
        </>
      )}
    </div>
  );
}
