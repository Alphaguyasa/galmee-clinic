import "server-only";
import type { AlertKind, PatientAlert, VitalValues } from "@/lib/vitals";
import { VITAL_FIELDS } from "@/lib/vitals";
import { byPatient, type LongTermPatient } from "@/lib/long-term";
import { readByIds, readPages } from "@/lib/read-pages";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

/** Allergies and long-term illness that stand now, allergies first. */
export async function listAlerts(patientId: string): Promise<PatientAlert[]> {
  await getSession();
  const { data, error } = await (await createClient())
    .from("cl_patient_alerts")
    .select("id, kind, label, detail, added_at")
    .eq("patient_id", patientId)
    .is("ended_at", null)
    .order("kind")
    .order("added_at")
    .limit(100);
  // An allergy that could not be read must not look like "no allergies".
  if (error) throw new Error("alerts_failed");
  return data.map((r) => ({ id: r.id, kind: r.kind as AlertKind, label: r.label, detail: r.detail, at: r.added_at }));
}

export type VitalsDTO = { id: string; visitId: string; at: string; takenBy: string; values: VitalValues };

/** The newest measurements of a patient the signed-in person may see. */
export async function listVitals(patientId: string, limit = 20): Promise<VitalsDTO[]> {
  await getSession();
  const { data, error } = await (await createClient())
    .from("cl_vitals")
    .select(`id, visit_id, taken_at, taken_by, ${VITAL_FIELDS.join(", ")}`)
    .eq("patient_id", patientId)
    .is("struck_at", null)
    .order("taken_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw new Error("vitals_failed");
  return (data as unknown as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    visitId: String(r.visit_id),
    at: String(r.taken_at),
    takenBy: String(r.taken_by),
    values: Object.fromEntries(VITAL_FIELDS.flatMap((f) => (r[f] === null || r[f] === undefined ? [] : [[f, Number(r[f])]]))),
  }));
}

export type CareResult = { ok: true } | { ok: false; code: "notAllowed" | "hasAllergy" | "invalid" | "locked" | "generic" };
function toResult(error: { message: string } | null): CareResult {
  if (!error) return { ok: true };
  const m = error.message.trim();
  if (m === "not_allowed") return { ok: false, code: "notAllowed" };
  if (m === "has_allergy") return { ok: false, code: "hasAllergy" };
  if (m === "bad_alert" || m === "bad_vitals" || m === "visit_cancelled") return { ok: false, code: "invalid" };
  return { ok: false, code: /^(locked|paused)$/.test(m) ? "locked" : "generic" };
}

export async function addAlert(input: { patientId: string; kind: AlertKind; label: string; detail: string }): Promise<CareResult> {
  await getSession();
  return toResult((await (await createClient()).rpc("cl_add_alert", { p_patient: input.patientId, p_kind: input.kind, p_label: input.label, p_detail: input.detail })).error);
}
export async function endAlert(id: string): Promise<CareResult> {
  await getSession();
  return toResult((await (await createClient()).rpc("cl_end_alert", { p_id: id })).error);
}
export async function addVitals(input: { visitId: string; values: VitalValues; clientRef: string }): Promise<CareResult> {
  await getSession();
  return toResult((await (await createClient()).rpc("cl_add_vitals", { p_visit: input.visitId, p_values: input.values, p_client_ref: input.clientRef })).error);
}
export async function strikeVitals(id: string): Promise<CareResult> {
  await getSession();
  return toResult((await (await createClient()).rpc("cl_strike_vitals", { p_id: id })).error);
}

/** Everybody with a long-term illness on the card, for doctors only (the database shows nobody else the illnesses). */
export async function listLongTerm(today: string): Promise<LongTermPatient[]> {
  await getSession();
  const supabase = await createClient();
  const { rows } = await readPages(
    (a, b) => supabase.from("cl_patient_alerts").select("patient_id, label").eq("kind", "condition").is("ended_at", null).order("id").range(a, b),
    20_000,
  );
  const conditions = byPatient(rows.map((r) => ({ patientId: r.patient_id, label: r.label })));
  const ids = [...conditions.keys()];
  const patients = await readByIds(ids, (some, a, b) => supabase.from("cl_patients").select("id, card_no, full_name, phone, customer_id").in("id", some).order("id").range(a, b));
  const [visits, bookings] = await Promise.all([
    readByIds(ids, (some, a, b) => supabase.from("cl_visits").select("patient_id, visit_date").in("patient_id", some).neq("status", "cancelled").order("id").range(a, b)),
    readByIds(
      patients.map((p) => p.customer_id),
      (some, a, b) =>
        supabase.from("bookings").select("customer_id, starts_at").eq("resource_type", "cl_doctor").in("customer_id", some).in("status", ["booked", "checked_in"]).gte("starts_at", `${today}T00:00:00+03:00`).order("id").range(a, b),
    ),
  ]);
  const last = new Map<string, string>();
  for (const v of visits) if (v.visit_date > (last.get(v.patient_id) ?? "")) last.set(v.patient_id, v.visit_date);
  const next = new Map<string, string>();
  for (const b of bookings) if (b.customer_id && (!next.has(b.customer_id) || b.starts_at < next.get(b.customer_id)!)) next.set(b.customer_id, b.starts_at);
  return patients.map((p) => ({
    patientId: p.id, cardNo: p.card_no, fullName: p.full_name, phone: p.phone, conditions: conditions.get(p.id) ?? [], lastVisit: last.get(p.id) ?? null, booked: next.get(p.customer_id) ?? null,
  }));
}
