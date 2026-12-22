import "server-only";
import { readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { accessWindowStart, nameOpenings, summarizeCardOpenings, type CardOpening, type StaffAccess } from "@/lib/card-access";
import { getSession } from "./session";

/** Enough for a busy week of a small clinic; the screen says so when the cap is reached. */
const MAX_VIEWS = 20_000;

export type CardAccessDTO = { since: string; total: number; capped: boolean; staff: StaffAccess[] };

/**
 * Patient-card openings in the last 7 days, per staff member. Owner and manager only (the
 * `cl_card_views` policy enforces the same); null for anyone else.
 */
export async function getCardAccess(): Promise<CardAccessDTO | null> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return null;
  const supabase = await createClient();
  const since = accessWindowStart();
  const [views, people] = await Promise.all([
    readPages(
      (from, to) =>
        supabase
          .from("cl_card_views")
          .select("viewer_id, patient_id, viewed_at")
          .gte("viewed_at", since)
          .order("viewed_at", { ascending: false })
          .order("id")
          .range(from, to),
      MAX_VIEWS,
    ),
    supabase.from("profiles").select("user_id, full_name, role").limit(200),
  ]);
  if (people.error) throw new Error("card_access_failed");
  const { rows, capped } = views;
  const staff = summarizeCardOpenings(rows, people.data, []);
  // Names only for the few patients shown in each person's recent list.
  const ids = [...new Set(staff.flatMap((s) => s.recent.map((r) => r.patientId)))];
  if (ids.length > 0) {
    const { data: patients, error } = await supabase.from("cl_patients").select("id, card_no, full_name").in("id", ids);
    if (error) throw new Error("card_access_failed");
    return { since, total: rows.length, capped, staff: summarizeCardOpenings(rows, people.data, patients) };
  }
  return { since, total: rows.length, capped, staff };
}

/** The last openings of one patient's card, with who opened it. Owner and manager only; null for anyone else. */
export async function getCardOpenings(patientId: string, limit = 10): Promise<CardOpening[] | null> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return null;
  const supabase = await createClient();
  const [views, people] = await Promise.all([
    supabase.from("cl_card_views").select("viewer_id, viewed_at").eq("patient_id", patientId).order("viewed_at", { ascending: false }).limit(limit),
    supabase.from("profiles").select("user_id, full_name, role").limit(200),
  ]);
  if (views.error || people.error) return null;
  return nameOpenings(views.data, people.data);
}
