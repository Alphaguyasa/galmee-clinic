import "server-only";
import { cashDay, type CashDay } from "@/lib/cash-day";
import { shiftDay } from "@/lib/income";
import { readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

export type CashDayDTO = CashDay & { names: Map<string, string>; /** Staff see only what they took in themselves. */ mineOnly: boolean };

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
  const { data: people } = await supabase.from("profiles").select("user_id, full_name");
  return {
    ...cashDay(rows.filter((p) => !TAKEN_BACK.has(p.ref_table ?? "")).map((p) => ({ userId: p.user_id, amount: Number(p.amount), method: p.method, atVisit: p.ref_table === "cl_visits" }))),
    names: new Map((people ?? []).map((p) => [p.user_id, p.full_name])),
    mineOnly,
  };
}
