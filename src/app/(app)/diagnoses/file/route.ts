import { getTranslations } from "next-intl/server";
import { diagnosisSheet } from "@/lib/diagnosis-report";
import { formatMonthParam, pickMonth } from "@/lib/month-report";
import { buildXlsx } from "@/lib/xlsx";
import { getDiagnoses } from "@/server/dal/diagnoses";
import { clinicToday } from "@/server/dal/visits";

/** The diagnoses of one month by age and sex as an Excel file. Doctors only (the data call checks the role). */
export async function GET(request: Request) {
  const month = pickMonth(new URL(request.url).searchParams.get("m") ?? undefined, clinicToday());
  const [report, t, ts] = await Promise.all([getDiagnoses(month), getTranslations("diagnoses"), getTranslations("patientsSeen")]);
  if (!report) return new Response(null, { status: 404 });
  const rows = diagnosisSheet(report, { diagnosis: t("name"), female: ts("female"), male: ts("male"), unknown: ts("unknown"), total: ts("total"), group: (g) => ts(`groups.${g}`) });
  return new Response(buildXlsx([{ name: t("sheet"), rows }]).buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="clinic-diagnoses-${formatMonthParam(month)}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
