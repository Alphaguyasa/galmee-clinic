import "server-only";
import { monthRange, type EthMonth } from "@/lib/month-report";
import { countPatientsSeen, type PatientsSeen } from "@/lib/patients-seen";
import { readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

const addisDay = (ts: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date(ts));

/** Who came in one Ethiopian month, by age and sex; cancelled visits are left out. Owner and manager only, null for anyone else. */
export async function getPatientsSeen(month: EthMonth): Promise<PatientsSeen | null> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return null;
  const supabase = await createClient();
  const { from: first, to: after } = monthRange(month);
  const { rows, capped } = await readPages(
    (from, to) =>
      supabase
        .from("cl_visits")
        .select("patient_id, visit_date, cl_patients(sex, birth_date, created_at)")
        .gte("visit_date", first)
        .lt("visit_date", after)
        .neq("status", "cancelled")
        .order("visit_date")
        .order("id")
        .range(from, to),
    50_000,
  );
  // Counts with visits missing would be wrong numbers shown as right ones.
  if (capped) throw new Error("patients_seen_too_many_visits");
  return countPatientsSeen(
    rows.map((v) => ({
      patientId: v.patient_id,
      visitDate: v.visit_date,
      sex: v.cl_patients?.sex === "female" || v.cl_patients?.sex === "male" ? v.cl_patients.sex : null,
      birthDate: v.cl_patients?.birth_date ?? null,
      registeredOn: v.cl_patients ? addisDay(v.cl_patients.created_at) : "",
    })),
    first,
    after,
  );
}
