import { getTranslations } from "next-intl/server";
import { formatMonthParam, pickMonth } from "@/lib/month-report";
import { patientsSeenCsv } from "@/lib/patients-seen";
import { getPatientsSeen } from "@/server/dal/patients-seen";
import { clinicToday } from "@/server/dal/visits";

/** Patients seen in one month as a CSV file. Owner and manager only (the data call checks the role). */
export async function GET(request: Request) {
  const month = pickMonth(new URL(request.url).searchParams.get("m") ?? undefined, clinicToday());
  const [report, t] = await Promise.all([getPatientsSeen(month), getTranslations("patientsSeen")]);
  if (!report) return new Response(null, { status: 404 });
  const csv = patientsSeenCsv(report, {
    visits: t("visits"),
    patients: t("patients"),
    registered: t("registered"),
    age: t("age"),
    female: t("female"),
    male: t("male"),
    unknown: t("unknown"),
    total: t("total"),
    group: (g) => t(`groups.${g}`),
  });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clinic-patients-${formatMonthParam(month)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
