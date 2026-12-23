import { getTranslations } from "next-intl/server";
import { labMonthSheet } from "@/lib/lab-month";
import { formatMonthParam, pickMonth } from "@/lib/month-report";
import { buildXlsx } from "@/lib/xlsx";
import { getLabMonth } from "@/server/dal/labs";
import { clinicToday } from "@/server/dal/visits";

/** The laboratory's month as an Excel file. The lab and doctors only (the data call checks the role). */
export async function GET(request: Request) {
  const month = pickMonth(new URL(request.url).searchParams.get("m") ?? undefined, clinicToday());
  const [rows, t] = await Promise.all([getLabMonth(month), getTranslations("lab")]);
  if (!rows) return new Response(null, { status: 404 });
  const sheet = labMonthSheet(rows, { test: t("test"), done: t("done"), waiting: t("stillWaiting"), flagged: t("notNormal"), result: t("analyte"), value: t("value"), count: t("count") });
  return new Response(buildXlsx([{ name: t("monthTitle"), rows: sheet }]).buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="clinic-lab-${formatMonthParam(month)}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
