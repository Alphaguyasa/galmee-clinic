import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { PrescriptionPaper } from "@/components/prescription-paper";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ageInYears } from "@/lib/age";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { openPatientCard } from "@/server/dal/patient-card";
import { getSession } from "@/server/dal/session";
import { getVisitNotes } from "@/server/dal/visit-notes";
import { clinicToday, getVisit } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

/** A prescription for one visit, printed on A4 for any pharmacy. Doctors only: it starts from the clinical notes. */
export default async function PrescriptionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [session, roles, visit, t, rawLocale] = await Promise.all([
    getSession(),
    getClinicalRoles(),
    getVisit(id),
    getTranslations("prescription"),
    getLocale(),
  ]);
  if (!visit || visit.status === "cancelled" || !roles.has("doctor")) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  // Reading the patient's details for the paper is a card opening, so it is logged like one.
  const [patient, notes] = await Promise.all([openPatientCard(visit.patient.id), getVisitNotes(visit.id)]);
  if (!patient) notFound();
  const today = clinicToday();

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6 *:min-w-0">
      <Link href={`/visits/${visit.id}`} className="inline-flex h-11 items-center gap-2 text-sm font-medium text-primary print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToVisit")}
      </Link>
      <PrescriptionPaper
        clinicName={session.tenant.name}
        dateLabel={`${formatEthiopianDate(today, locale)} (${today})`}
        patientName={patient.fullName}
        facts={[
          { label: t("cardNo"), value: String(patient.cardNo) },
          ...(patient.sex ? [{ label: t("sex"), value: t(`sexes.${patient.sex}`) }] : []),
          ...(patient.birthDate ? [{ label: t("age"), value: t("years", { n: ageInYears(patient.birthDate) }) }] : []),
          ...(patient.phone ? [{ label: t("phone"), value: patient.phone }] : []),
          ...(patient.address ? [{ label: t("address"), value: patient.address }] : []),
        ]}
        treatment={notes?.treatment ?? ""}
        diagnosis={notes?.diagnosis ?? null}
        doctorId={session.userId}
        doctorName={session.profile.fullName}
      />
    </div>
  );
}
