import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

/**
 * Bills corrected after the visit was closed (`cl_bill_voids`, `cl_reopen_bill`). Newer than the generated types; on a
 * database without them nothing is offered.
 */
type Row = { services_total: number; paid_total: number; debt_posted: number; closed_at: string; reason: string; created_by_name: string | null; created_at: string };
type Answer<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
type Db = {
  rpc(fn: "cl_reopen_bill", args: { p_visit: string; p_reason: string }): Answer<string>;
  from(table: "cl_bill_voids"): { select(columns: string): { eq(column: string, value: string): { order(column: string, o: { ascending: boolean }): { limit(n: number): Answer<Row[]> } } } };
};
const db = async () => (await createClient()) as unknown as Db;

export type BillVoidDTO = { total: number; paid: number; onCredit: number; closedAt: string; reason: string; by: string | null; at: string };

/** The bills this visit had before, newest first; null when this database cannot correct a bill. */
export const listBillVoids = cache(async (visitId: string): Promise<BillVoidDTO[] | null> => {
  await getSession();
  const { data, error } = await (await db())
    .from("cl_bill_voids")
    .select("services_total, paid_total, debt_posted, closed_at, reason, created_by_name, created_at")
    .eq("visit_id", visitId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error || !data) return null;
  return data.map((r) => ({ total: Number(r.services_total), paid: Number(r.paid_total), onCredit: Number(r.debt_posted), closedAt: r.closed_at, reason: r.reason, by: r.created_by_name, at: r.created_at }));
});

export type ReopenResult = { ok: true } | { ok: false; code: "reason" | "notAllowed" | "notClosed" | "locked" | "generic" };
export async function reopenBill(visitId: string, reason: string): Promise<ReopenResult> {
  const { error } = await (await db()).rpc("cl_reopen_bill", { p_visit: visitId, p_reason: reason });
  if (!error) return { ok: true };
  const m = error.message.trim();
  if (m === "reason_required") return { ok: false, code: "reason" };
  if (m === "not_allowed") return { ok: false, code: "notAllowed" };
  if (m === "not_closed") return { ok: false, code: "notClosed" };
  return { ok: false, code: /^(locked|paused)$/.test(m) ? "locked" : "generic" };
}
