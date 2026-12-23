import "server-only";
import { countDiagnoses, type DiagnosisReport } from "@/lib/diagnosis-report";
import { monthRange, type EthMonth } from "@/lib/month-report";
import { readByIds, readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { getClinicalRoles } from "./clinical-roles";

/** The diagnoses of one Ethiopian month over all doctors. Doctors only, as the notes themselves; null for anyone else. */
export async function getDiagnoses(month: EthMonth): Promise<DiagnosisReport | null> {
  if (!(await getClinicalRoles()).has("doctor")) return null;
  const supabase = await createClient();
  const { from: first, to: after } = monthRange(month);
  const { rows, capped } = await readPages(
    (from, to) =>
      supabase
        .from("cl_visits")
        .select("id, visit_date, cl_patients(sex, birth_date)")
        .gte("visit_date", first)
        .lt("visit_date", after)
        .neq("status", "cancelled")
        .order("visit_date")
        .order("id")
        .range(from, to),
    50_000,
  );
  // Counts with visits missing would be wrong numbers shown as right ones.
  if (capped) throw new Error("diagnoses_too_many_visits");
  const notes = await readByIds(
    rows.map((v) => v.id),
    (some, from, to) => supabase.from("cl_visit_notes").select("visit_id, diagnosis").in("visit_id", some).order("visit_id").range(from, to),
  );
  const byVisit = new Map(notes.map((n) => [n.visit_id, n.diagnosis]));
  return countDiagnoses(
    rows.map((v) => ({
      diagnosis: byVisit.get(v.id) ?? null,
      visitDate: v.visit_date,
      sex: v.cl_patients?.sex === "female" || v.cl_patients?.sex === "male" ? v.cl_patients.sex : null,
      birthDate: v.cl_patients?.birth_date ?? null,
    })),
  );
}
