import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { takeRepaymentBack } from "@/actions/bills";
import { RepaymentVoidForm } from "@/components/galmee/repayment-void-form";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import { voidStrings } from "@/lib/galmee/repayment-void";
import { getPatientAccount } from "@/server/dal/patient-card";
import { getRepayment, getStatementMarks } from "@/server/dal/repayment-voids";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

/** One repayment, and the way to take it back when it was written down by mistake (owner and managers). */
export default async function RepaymentPage({ params }: { params: Promise<{ id: string; payment: string }> }) {
  const parsed = z.object({ id: z.uuid(), payment: z.uuid() }).safeParse(await params);
  if (!parsed.success) notFound();
  const { id, payment } = parsed.data;
  const patient = await getPatientAccount(id);
  if (!patient) notFound();
  const [{ profile }, repayment, marks, t, tv, rawLocale] = await Promise.all([
    getSession(), getRepayment(patient.customerId, payment), getStatementMarks(patient.customerId), getTranslations("card"), getTranslations("visit"), getLocale(),
  ]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  if (!repayment || !marks) notFound();
  if (profile.role !== "owner" && profile.role !== "manager") redirect(`/patients/${id}`);
  const s = voidStrings(locale);

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0">
      <div className="grid gap-1">
        <Link href={`/patients/${id}`} className="inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          {t("backToCard")}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{s.title}</h1>
        <p>{s.lead}</p>
      </div>
      <div className="grid gap-1 rounded-md border bg-card p-4">
        <p className="font-semibold break-words">{patient.fullName}</p>
        <p className="num text-2xl font-bold">{formatBirr(repayment.amount, locale)}</p>
        <p className="num text-sm break-words text-muted-foreground">
          {[formatEthiopianDate(repayment.at, locale), repayment.method === "cash" || repayment.method === "telebirr" ? tv(`billMethods.${repayment.method}`) : repayment.method, repayment.reference, repayment.by].filter(Boolean).join(" · ")}
        </p>
      </div>
      {clinicToday(new Date(repayment.at)) !== clinicToday() ? <p className="rounded-md bg-warn/10 p-3 text-sm font-semibold text-warn">{s.otherDay}</p> : null}
      <RepaymentVoidForm lang={locale} paymentId={repayment.id} backHref={`/patients/${id}`} onVoid={takeRepaymentBack} />
    </div>
  );
}
