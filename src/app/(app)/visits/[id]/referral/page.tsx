import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { ReferralLetter } from "@/components/referral-letter";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ageInYears } from "@/lib/age";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { allergyLine, vitalLines } from "@/lib/vitals";
import { listAlerts, listVitals } from "@/server/dal/care";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { getCardLabs, openPatientCard } from "@/server/dal/patient-card";
import { getSession } from "@/server/dal/session";
import { getVisitNotes } from "@/server/dal/visit-notes";
import { clinicToday, getVisit, getVisitLines } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** A referral letter for one visit, printed on A4. Doctors only: it carries the clinical notes. */
export default async function ReferralPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [session, roles, visit, t, rawLocale] = await Promise.all([
    getSession(),
    getClinicalRoles(),
    getVisit(id),
    getTranslations("referral"),
    getLocale(),
  ]);
  if (!visit || visit.status === "cancelled" || !roles.has("doctor")) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  // Reading the patient's details for the letter is a card opening, so it is logged like one.
  const [patient, notes, labs, lines] = await Promise.all([
    openPatientCard(visit.patient.id),
    getVisitNotes(visit.id),
    getCardLabs(visit.patient.id),
    getVisitLines(visit.id),
  ]);
  if (!patient) notFound();

  const today = clinicToday();
  const facts = [
    { label: t("cardNo"), value: String(patient.cardNo) },
    ...(patient.sex ? [{ label: t("sex"), value: t(`sexes.${patient.sex}`) }] : []),
    ...(patient.birthDate ? [{ label: t("age"), value: t("years", { n: ageInYears(patient.birthDate) }) }] : []),
    ...(patient.phone ? [{ label: t("phone"), value: patient.phone }] : []),
    ...(patient.address ? [{ label: t("address"), value: patient.address }] : []),
    { label: t("visitDate"), value: `${formatEthiopianDate(visit.visitDate, locale)} (${visit.visitDate})` },
  ];
  const [alerts, vitals, tCare] = await Promise.all([listAlerts(patient.id), listVitals(patient.id), getTranslations("care")]);
  const conditions = (alerts ?? []).filter((a) => a.kind === "condition").map((a) => (a.detail ? `${a.label} (${a.detail})` : a.label));
  const measured = vitals?.find((v) => v.visitId === visit.id);
  const clinical = [
    { label: tCare("allergies"), value: alerts ? allergyLine(alerts, tCare("noneKnownShort")) : null },
    { label: tCare("conditions"), value: conditions.join(", ") || null },
    { label: tCare("vitals"), value: measured ? vitalLines(measured.values).map((l) => `${tCare(`short.${l.key}`)} ${l.value}`).join(" · ") : null },
    { label: t("complaint"), value: notes?.complaint ?? null },
    { label: t("findings"), value: notes?.findings ?? null },
    { label: t("diagnosis"), value: notes?.diagnosis ?? null },
    { label: t("treatment"), value: notes?.treatment ?? null },
  ].filter((c): c is { label: string; value: string } => Boolean(c.value));
  const labLines = labs
    .filter((l) => l.visitId === visit.id && l.status === "completed")
    .flatMap((l) =>
      l.results.map((r) => ({
        test: l.testName === r.analyte ? r.analyte : `${l.testName}: ${r.analyte}`,
        result: [r.value, r.unit].filter(Boolean).join(" "),
        range: r.referenceRange ?? "",
        flag: r.flag === "high" || r.flag === "low" || r.flag === "abnormal" ? t(`flags.${r.flag}`) : "",
      })),
    );

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6 *:min-w-0">
      <Link
        href={`/visits/${visit.id}`}
        className="inline-flex h-11 items-center gap-2 text-sm font-medium text-primary print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToVisit")}
      </Link>
      <ReferralLetter
        clinicName={session.tenant.name}
        dateLabel={`${formatEthiopianDate(today, locale)} (${today})`}
        patientName={patient.fullName}
        facts={facts}
        clinical={clinical}
        services={lines.map((l) => l.serviceName)}
        labLines={labLines}
        doctorName={session.profile.fullName}
      />
    </div>
  );
}
