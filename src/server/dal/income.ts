import "server-only";
import { readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { summarizeIncome, type DailyIncome, type IncomeVisit } from "@/lib/income";
import { monthRange, summarizeByDay, weekRange, type EthMonth, type MonthlyIncome } from "@/lib/month-report";
import { incomeByDoctor, type DoctorRow } from "@/lib/doctor-income";
import { getSession } from "./session";

const addisDay = (ts: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date(ts));

/** Closed and billed visits with their service lines, for clinic days [fromDay, toDay). Owner and manager only. */
async function closedVisits(fromDay: string, toDay: string): Promise<(IncomeVisit & { day: string; doctorId: string | null })[] | null> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return null;
  const supabase = await createClient();
  const { rows, capped } = await readPages(
    (from, to) =>
      supabase
        .from("cl_visits")
        .select("closed_at, doctor_id, paid_total, debt_posted, cl_visit_services(service_id, service_name, kind, line_total, reversed_at)")
        .eq("status", "done")
        .gte("closed_at", `${fromDay}T00:00:00+03:00`)
        .lt("closed_at", `${toDay}T00:00:00+03:00`)
        .order("closed_at", { ascending: true })
        .order("id")
        .range(from, to),
    50_000,
  );
  // A total with visits missing would be a wrong number shown as a right one.
  if (capped) throw new Error("income_too_many_visits");
  return rows.map((v) => ({
    day: v.closed_at ? addisDay(v.closed_at) : fromDay,
    doctorId: v.doctor_id,
    paidTotal: Number(v.paid_total),
    debtPosted: Number(v.debt_posted),
    lines: v.cl_visit_services.map((l) => ({
      serviceId: l.service_id,
      serviceName: l.service_name,
      kind: l.kind,
      lineTotal: Number(l.line_total ?? 0),
      reversed: Boolean(l.reversed_at),
    })),
  }));
}

/**
 * Income for one clinic day (Addis Ababa): every visit closed and billed that day, by service.
 * Owner and manager only.
 */
export async function getDailyIncome(day: string): Promise<DailyIncome | null> {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const visits = await closedVisits(day, next.toISOString().slice(0, 10));
  return visits ? summarizeIncome(visits) : null;
}

async function periodIncome(from: string, to: string): Promise<MonthlyIncome | null> {
  const visits = await closedVisits(from, to);
  if (!visits) return null;
  const days = summarizeByDay(
    visits.map((v) => ({
      day: v.day,
      paidTotal: v.paidTotal,
      debtPosted: v.debtPosted,
      billed: v.lines.reduce((sum, l) => (l.reversed ? sum : sum + l.lineTotal), 0),
    })),
  );
  return { ...summarizeIncome(visits), days };
}

/** Income for one Ethiopian month: totals, by service and by day. Owner and manager only. */
export async function getMonthlyIncome(month: EthMonth): Promise<MonthlyIncome | null> {
  const { from, to } = monthRange(month);
  return periodIncome(from, to);
}

/** Income for one week (Monday to Sunday): totals, by service and by day. Owner and manager only. */
export async function getWeeklyIncome(monday: string): Promise<MonthlyIncome | null> {
  const { from, to } = weekRange(monday);
  return periodIncome(from, to);
}

/** One Ethiopian month by the doctor of each visit; `name` is null when that person is not listed here any more. Owner and manager only. */
export async function getDoctorIncome(month: EthMonth): Promise<(DoctorRow & { name: string | null })[] | null> {
  const { from, to } = monthRange(month);
  const visits = await closedVisits(from, to);
  if (!visits) return null;
  const rows = incomeByDoctor(visits);
  const ids = rows.flatMap((r) => (r.doctorId ? [r.doctorId] : []));
  if (ids.length === 0) return rows.map((r) => ({ ...r, name: null }));
  const { data, error } = await (await createClient()).from("profiles").select("user_id, full_name").in("user_id", ids);
  if (error) throw new Error("doctor_names_failed");
  const names = new Map(data.map((p) => [p.user_id, p.full_name]));
  return rows.map((r) => ({ ...r, name: r.doctorId ? (names.get(r.doctorId) ?? null) : null }));
}
