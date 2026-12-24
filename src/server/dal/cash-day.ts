import "server-only";
import { clinicClock, clinicDayOf } from "@/lib/appointments";
import { cashDay, type CashDay } from "@/lib/galmee/cash-day";
import { shiftDay } from "@/lib/income";
import type { BookPayment } from "@/lib/month-book";
import { readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

export type CashDayDTO = { cash: CashDay; names: Map<string, string>; /** Staff see only what they took in themselves: then their own name. */ mine: string | null };

/** Payments of a bill that was corrected and repayments written down by mistake: that money never came in. */
const TAKEN_BACK = new Set(["cl_bill_voids", "repayment_voids"]);

/** Every payment recorded on one clinic day (Addis Ababa), old balances paid back included. */
export async function getCashDay(day: string): Promise<CashDayDTO> {
  const session = await getSession();
  const mineOnly = session.profile.role !== "owner" && session.profile.role !== "manager";
  const supabase = await createClient();
  const { rows, capped } = await readPages((from, to) => {
    let query = supabase
      .from("payments")
      .select("id, user_id, amount, method, ref_table")
      .gte("created_at", `${day}T00:00:00+03:00`)
      .lt("created_at", `${shiftDay(day, 1)}T00:00:00+03:00`);
    if (mineOnly) query = query.eq("user_id", session.userId);
    return query.order("id").range(from, to);
  }, 20_000);
  // A total with payments missing would be a wrong number shown as a right one.
  if (capped) throw new Error("cash_day_too_many_payments");
  // read-ok: only the names beside the figures; a line without one stays right.
  const { data: people } = await supabase.from("profiles").select("user_id, full_name");
  return {
    cash: cashDay(rows.filter((p) => !TAKEN_BACK.has(p.ref_table ?? "")).map((p) => ({ userId: p.user_id, amount: Number(p.amount), method: p.method, current: p.ref_table === "cl_visits" }))),
    names: new Map((people ?? []).map((p) => [p.user_id, p.full_name])),
    mine: mineOnly ? session.profile.fullName : null,
  };
}

/** Every payment of the clinic days [first, after), oldest first. Owner and manager only, null for anyone else. */
export async function listPayments(first: string, after: string): Promise<BookPayment[] | null> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return null;
  const supabase = await createClient();
  const { rows, capped } = await readPages(
    (from, to) =>
      supabase
        .from("payments")
        .select("id, user_id, amount, method, reference, ref_table, created_at")
        .gte("created_at", `${first}T00:00:00+03:00`)
        .lt("created_at", `${after}T00:00:00+03:00`)
        .order("created_at")
        .order("id")
        .range(from, to),
    50_000,
  );
  if (capped) throw new Error("month_book_too_many_payments");
  // read-ok: only the names beside the figures; a line without one stays right.
  const { data: people } = await supabase.from("profiles").select("user_id, full_name");
  const names = new Map((people ?? []).map((p) => [p.user_id, p.full_name]));
  return rows
    .filter((p) => !TAKEN_BACK.has(p.ref_table ?? ""))
    .map((p) => ({ day: clinicDayOf(p.created_at), clock: clinicClock(p.created_at), amount: Number(p.amount), method: p.method, reference: p.reference, atVisit: p.ref_table === "cl_visits", by: (p.user_id && names.get(p.user_id)) || null }));
}
