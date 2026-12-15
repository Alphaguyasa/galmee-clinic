import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { PatientImportForm } from "@/components/patient-import-form";
import { getSession } from "@/server/dal/session";

export default async function PatientImportPage() {
  const [{ profile }, t] = await Promise.all([getSession(), getTranslations("patientImport")]);
  if (profile.role !== "owner" && profile.role !== "manager") notFound();
  return (
    <div className="grid max-w-2xl gap-4">
      <Link href="/patients" className="flex h-12 items-center gap-2 justify-self-start text-sm text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      <PatientImportForm />
    </div>
  );
}
