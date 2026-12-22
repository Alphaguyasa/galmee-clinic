import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { CardNoTab } from "@/components/card-no-tab";
import { PatientForm } from "@/components/patient-form";
import { ageInYears } from "@/lib/age";
import { openPatientCard } from "@/server/dal/patient-card";

// Shows what the card shows, so opening it is written to the card-opening log like the card itself.
export const dynamic = "force-dynamic";

export default async function EditPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [patient, t] = await Promise.all([openPatientCard(id), getTranslations("patients")]);
  if (!patient) notFound();
  return (
    <div className="mx-auto grid w-full max-w-md gap-6">
      <Link href={`/patients/${id}`} prefetch={false} className="inline-flex h-11 items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToCard")}
      </Link>
      <div className="grid gap-2">
        <CardNoTab cardNo={patient.cardNo} label={t("cardNo")} className="w-fit" />
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("editTitle")}</h1>
        <p className="text-muted-foreground">{t("editIntro")}</p>
      </div>
      <PatientForm
        patient={{
          id,
          fullName: patient.fullName,
          phone: patient.phone ?? "",
          sex: patient.sex,
          age: patient.birthDate ? String(ageInYears(patient.birthDate)) : "",
          address: patient.address ?? "",
        }}
      />
    </div>
  );
}
