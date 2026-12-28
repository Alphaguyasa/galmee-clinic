import "server-only";
import { createClient } from "@/lib/supabase/server";
import { readByIds, readPages } from "@/lib/read-pages";
import { mergeOwed, type OwedRow } from "@/lib/owed";
import { owingSince } from "./owing-since";
import { getSession } from "./session";

export type OwedRowDTO = OwedRow;

/**
 * Every patient who owes the clinic, oldest unpaid debt first, from the core `customer_balances` view.
 * Owner and manager only; returns null for anyone else.
 */
export async function listPatientsWhoOwe(): Promise<OwedRowDTO[] | null> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return null;
  const supabase = await createClient();
  const { rows: balances } = await readPages(
    (from, to) =>
      supabase
        .from("customer_balances")
        .select("customer_id, balance")
        .gt("balance", 0)
        .order("customer_id")
        .range(from, to),
    20_000,
  );
  const ids = balances.flatMap((b) => (b.customer_id ? [b.customer_id] : []));
  const [patients, since] = await Promise.all([
    readByIds(ids, (some, from, to) =>
      supabase.from("cl_patients").select("id, card_no, full_name, phone, customer_id").in("customer_id", some).order("id").range(from, to),
    ),
    owingSince(balances),
  ]);
  const rows = balances.map((b) => ({ ...b, oldest_debt_at: since.get(b.customer_id ?? "") ?? null }));
  return mergeOwed(rows.sort((a, b) => Date.parse(a.oldest_debt_at ?? "9999-12-31") - Date.parse(b.oldest_debt_at ?? "9999-12-31")), patients);
}
