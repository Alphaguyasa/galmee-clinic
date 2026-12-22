import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { PrintButton } from "@/components/print-button";
import { defaultLocale, isLocale } from "@/i18n/config";
import { ageInYears } from "@/lib/age";
import { clinicDayOf } from "@/lib/appointments";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { getLabReport } from "@/server/dal/labs";
import { getSession } from "@/server/dal/session";

/** The results the patient takes home: every finished test of the same visit on one A4 sheet. Lab staff and doctors only. */
export default async function LabReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [session, roles, t, tLab, rawLocale] = await Promise.all([
    getSession(),
    getClinicalRoles(),
    getTranslations("labReport"),
    getTranslations("lab"),
    getLocale(),
  ]);
  if (!roles.has("doctor") && !roles.has("lab")) notFound();
  const report = await getLabReport(id);
  if (!report) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const p = report.patient;
  const day = (ts: string) => `${formatEthiopianDate(clinicDayOf(ts), locale)} (${clinicDayOf(ts)})`;
  const facts = [
    { label: t("cardNo"), value: String(p.cardNo) },
    ...(p.sex === "female" || p.sex === "male" ? [{ label: t("sex"), value: tLab(`sex.${p.sex}`) }] : []),
    ...(p.birthDate ? [{ label: t("age"), value: t("years", { n: ageInYears(p.birthDate) }) }] : []),
    { label: t("requested"), value: day(report.requestedAt) },
    { label: t("reported"), value: day(report.reportedAt) },
  ];

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6 *:min-w-0">
      <div className="grid gap-3 print:hidden">
        <Link href={`/lab/${id}`} className="inline-flex h-11 items-center gap-2 text-sm font-medium text-primary">
          <ArrowLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        {report.waiting > 0 ? <p className="text-sm font-medium text-warning">{t("stillWaiting", { count: report.waiting })}</p> : null}
        <PrintButton label={t("print")} />
      </div>
      <article className="letter-paper grid gap-5 rounded-md border bg-white p-6 text-[0.9375rem] leading-relaxed text-black print:gap-4">
        <header className="grid gap-1 border-b-2 border-black pb-3">
          <p className="text-xl font-bold break-words">{session.tenant.name}</p>
          <h2 className="text-sm font-bold tracking-wide uppercase">{t("heading")}</h2>
        </header>
        <section className="grid gap-1" aria-label={t("patient")}>
          <p className="text-lg font-bold break-words">{p.fullName}</p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
            {facts.map((f) => (
              <div key={f.label} className="contents">
                <dt className="font-semibold">{f.label}</dt>
                <dd className="num break-words">{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        {report.tests.map((test) => (
          <section key={test.id} className="grid break-inside-avoid gap-1">
            <h3 className="font-bold break-words">{test.testName}</h3>
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="border-b border-black text-left align-bottom">
                  <th className="w-[34%] py-1 pr-2 font-semibold">{tLab("analyte")}</th>
                  <th className="py-1 pr-2 font-semibold">{tLab("value")}</th>
                  <th className="py-1 pr-2 font-semibold">{tLab("range")}</th>
                  <th className="w-[20%] py-1 font-semibold">{tLab("flag")}</th>
                </tr>
              </thead>
              <tbody>
                {test.results.map((r) => (
                  <tr key={r.analyte} className="border-b border-neutral-300 align-top">
                    <td className="py-1 pr-2 break-words">{r.analyte}</td>
                    <td className="num py-1 pr-2 break-words">{[r.value, r.unit].filter(Boolean).join(" ")}</td>
                    <td className="num py-1 pr-2 break-words">{r.referenceRange}</td>
                    <td className="py-1 font-semibold break-words">
                      {r.flag === "low" || r.flag === "high" || r.flag === "abnormal" ? tLab(`flags.${r.flag}`) : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        <p className="text-sm">{t("note")}</p>
        <footer className="grid break-inside-avoid grid-cols-2 gap-6 pt-6">
          <div className="grid content-start gap-1">
            <span className="border-t border-black pt-1">&nbsp;</span>
            <span className="text-sm">{t("signature")}</span>
          </div>
          <div className="grid content-start gap-1">
            <span className="border-t border-black pt-1">&nbsp;</span>
            <span className="text-sm">{t("stamp")}</span>
          </div>
        </footer>
      </article>
    </div>
  );
}
