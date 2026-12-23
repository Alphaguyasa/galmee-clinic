import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { PhoneMessages } from "@/components/galmee/phone-messages";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { clinicClock, clinicDayOf } from "@/lib/appointments";
import { appointmentMessages, MESSAGE_LANGS, missedMessages, owedMessages } from "@/lib/clinic-messages";
import type { PhoneMessage } from "@/lib/galmee/phone-messages";
import { shiftDay } from "@/lib/income";
import { cn } from "@/lib/utils";
import { getAppointmentsForDay, listMissed } from "@/server/dal/appointments";
import { isFrontDesk } from "@/server/dal/clinical-roles";
import { listPatientsWhoOwe } from "@/server/dal/owed";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

// Appointments and balances change all day; always read fresh.
export const dynamic = "force-dynamic";

const ABOUT = ["tomorrow", "today", "missed", "owed"] as const;
const NONE = { tomorrow: "noneTomorrow", today: "noneToday", missed: "noneMissed", owed: "noneOwed" } as const;
const LANG_NAMES = { am: "አማርኛ", om: "Afaan Oromoo", en: "English" } as const;

/** Written and ready, sent from the clinic's own phone one tap at a time (reception, owner and managers; balances only the office). */
export default async function PatientMessagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, { tenant, profile, userId }, allowed, t, tA, rawLocale] = await Promise.all([searchParams, getSession(), isFrontDesk(), getTranslations("patientMessages"), getTranslations("appointments"), getLocale()]);
  if (!allowed) redirect("/appointments");
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const topics = ABOUT.filter((a) => a !== "owed" || profile.role !== "staff");
  const about = topics.find((a) => a === sp.about) ?? "tomorrow";
  const lang = MESSAGE_LANGS.find((l) => l === sp.lang) ?? locale;
  const today = clinicToday();

  let rows: PhoneMessage[];
  if (about === "owed") {
    rows = owedMessages(tenant.name, lang, today, (await listPatientsWhoOwe()) ?? []);
  } else if (about === "missed") {
    rows = missedMessages(tenant.name, lang, (await listMissed(30, today)).map((r) => ({ ...r, day: clinicDayOf(r.startsAt), clock: clinicClock(r.startsAt) })));
  } else {
    const now = new Date().toISOString();
    const booked = await getAppointmentsForDay(about === "today" ? today : shiftDay(today, 1));
    rows = appointmentMessages(
      tenant.name,
      lang,
      booked.flatMap((r) => (r.status === "booked" && r.startsAt > now && r.cardNo !== null && r.fullName !== null ? [{ id: r.id, day: clinicDayOf(r.startsAt), clock: clinicClock(r.startsAt), cardNo: r.cardNo, fullName: r.fullName, phone: r.phone }] : [])),
    );
  }
  const chip = (on: boolean) => cn(buttonVariants({ variant: on ? "default" : "outline" }), "h-auto min-h-12 whitespace-normal");

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <Link href="/appointments" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {tA("title")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      <nav aria-label={t("about")} className="grid grid-cols-2 gap-2">
        {topics.map((a) => (
          <Link key={a} href={`/messages?about=${a}&lang=${lang}`} replace prefetch={false} aria-current={a === about ? "page" : undefined} className={chip(a === about)}>
            {t(a)}
          </Link>
        ))}
      </nav>
      <nav aria-label={t("language")} className="grid gap-1">
        <span className="text-sm text-muted-foreground" aria-hidden>
          {t("language")}
        </span>
        <span className="flex flex-wrap gap-2">
          {MESSAGE_LANGS.map((l) => (
            <Link key={l} href={`/messages?about=${about}&lang=${l}`} replace prefetch={false} lang={l} aria-current={l === lang ? "true" : undefined} className={chip(l === lang)}>
              {LANG_NAMES[l]}
            </Link>
          ))}
        </span>
      </nav>
      {rows.length === 0 ? <EmptyState icon={MessageSquareText} message={t(NONE[about])} /> : <PhoneMessages groups={[{ title: t(about), rows }]} scope={`clinic:${tenant.id}:${userId}`} today={today} lang={locale} />}
    </div>
  );
}
