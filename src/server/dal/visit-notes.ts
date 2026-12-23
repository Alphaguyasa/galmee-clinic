import "server-only";
import { createClient } from "@/lib/supabase/server";
import { usualLines } from "@/lib/phrases";
import { getSession } from "./session";

export type VisitNotesDTO = {
  complaint: string | null;
  findings: string | null;
  diagnosis: string | null;
  treatment: string | null;
  updatedAt: string;
};

/**
 * The doctor's notes on a visit. Row-level security returns nothing to anyone
 * without the doctor role, so callers only ask for doctors.
 */
export async function getVisitNotes(visitId: string): Promise<VisitNotesDTO | null> {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cl_visit_notes")
    .select("complaint, findings, diagnosis, treatment, updated_at")
    .eq("visit_id", visitId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    complaint: data.complaint,
    findings: data.findings,
    diagnosis: data.diagnosis,
    treatment: data.treatment,
    updatedAt: data.updated_at,
  };
}

export type UsualLines = { diagnosis: string[]; treatment: string[] };

/** What this doctor writes often, from their own newest 300 notes. Empty when they cannot be read: it is only a help. */
export async function getUsualLines(): Promise<UsualLines> {
  const { userId } = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cl_visit_notes")
    .select("diagnosis, treatment")
    .eq("author_id", userId)
    .order("updated_at", { ascending: false })
    .order("visit_id")
    .limit(300);
  if (error) return { diagnosis: [], treatment: [] };
  return { diagnosis: usualLines(data.map((n) => n.diagnosis)), treatment: usualLines(data.map((n) => n.treatment)) };
}

export type SaveNotesResult =
  | { ok: true; updatedAt: string }
  | { ok: false; code: "notAllowed" | "notFound" | "cancelled" | "generic" };

export async function saveVisitNotes(input: {
  visitId: string;
  complaint: string | null;
  findings: string | null;
  diagnosis: string | null;
  treatment: string | null;
}): Promise<SaveNotesResult> {
  const session = await getSession();
  const supabase = await createClient();
  const { data: visit, error: visitError } = await supabase
    .from("cl_visits")
    .select("status")
    .eq("id", input.visitId)
    .maybeSingle();
  if (visitError) return { ok: false, code: "generic" };
  if (!visit) return { ok: false, code: "notFound" };
  if (visit.status === "cancelled") return { ok: false, code: "cancelled" };

  const updatedAt = new Date().toISOString();
  // Insert and update are both limited to the doctor role by row-level security;
  // the tenant comes from the column default and the composite key to the visit.
  const { error } = await supabase.from("cl_visit_notes").upsert(
    {
      visit_id: input.visitId,
      complaint: input.complaint,
      findings: input.findings,
      diagnosis: input.diagnosis,
      treatment: input.treatment,
      author_id: session.userId,
      updated_at: updatedAt,
    },
    { onConflict: "visit_id" },
  );
  if (!error) return { ok: true, updatedAt };
  return { ok: false, code: error.code === "42501" ? "notAllowed" : "generic" };
}
