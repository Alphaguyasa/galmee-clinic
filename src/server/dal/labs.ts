import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

export type LabOrderStatus = "requested" | "completed" | "cancelled";
export type LabOrderDTO = { id: string; testName: string; note: string | null; status: LabOrderStatus; requestedAt: string };

/** Lab orders on a visit. Only doctor and lab roles can read them (RLS); others get an empty list. */
export async function getVisitLabOrders(visitId: string): Promise<LabOrderDTO[]> {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cl_lab_orders")
    .select("id, test_name, note, status, requested_at")
    .eq("visit_id", visitId)
    .order("requested_at", { ascending: true });
  if (error) return [];
  return data.map((o) => ({
    id: o.id,
    testName: o.test_name,
    note: o.note,
    status: o.status as LabOrderStatus,
    requestedAt: o.requested_at,
  }));
}

export type RequestLabResult = { ok: true } | { ok: false; code: "notAllowed" | "closed" | "notFound" | "generic" };

export async function requestLab(input: { visitId: string; serviceId: string; note?: string; clientRef: string }): Promise<RequestLabResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cl_request_lab", {
    p_visit: input.visitId,
    p_service: input.serviceId,
    p_note: input.note,
    p_client_ref: input.clientRef,
  });
  if (!error) return { ok: true };
  const msg = error.message;
  const code = msg.includes("not_allowed")
    ? "notAllowed"
    : msg.includes("visit_closed")
      ? "closed"
      : msg.includes("not_found")
        ? "notFound"
        : "generic";
  return { ok: false, code };
}

export type LabQueueRowDTO = {
  id: string;
  testName: string;
  note: string | null;
  requestedAt: string;
  patient: { cardNo: number; fullName: string; sex: string | null };
  queueNo: number | null;
};

/** Lab orders still waiting for a result, oldest first. Lab and doctor roles only (RLS). */
export async function getLabQueue(): Promise<LabQueueRowDTO[]> {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cl_lab_orders")
    .select("id, test_name, note, requested_at, cl_patients(card_no, full_name, sex), cl_visits(queue_no)")
    .eq("status", "requested")
    .order("requested_at", { ascending: true })
    .limit(200);
  if (error) return [];
  return data.map((o) => ({
    id: o.id,
    testName: o.test_name,
    note: o.note,
    requestedAt: o.requested_at,
    patient: { cardNo: o.cl_patients?.card_no ?? 0, fullName: o.cl_patients?.full_name ?? "", sex: o.cl_patients?.sex ?? null },
    queueNo: o.cl_visits?.queue_no ?? null,
  }));
}

export type LabOrderDetailDTO = LabQueueRowDTO & {
  status: LabOrderStatus;
  visitId: string;
  results: { analyte: string; value: string; unit: string | null; referenceRange: string | null; flag: string | null }[];
};

export async function getLabOrder(id: string): Promise<LabOrderDetailDTO | null> {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cl_lab_orders")
    .select(
      "id, visit_id, test_name, note, status, requested_at, cl_patients(card_no, full_name, sex), cl_visits(queue_no), cl_lab_results(analyte, value, unit, reference_range, flag, entered_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id,
    visitId: data.visit_id,
    testName: data.test_name,
    note: data.note,
    status: data.status as LabOrderStatus,
    requestedAt: data.requested_at,
    patient: {
      cardNo: data.cl_patients?.card_no ?? 0,
      fullName: data.cl_patients?.full_name ?? "",
      sex: data.cl_patients?.sex ?? null,
    },
    queueNo: data.cl_visits?.queue_no ?? null,
    results: [...data.cl_lab_results]
      .sort((a, b) => a.entered_at.localeCompare(b.entered_at))
      .map((r) => ({ analyte: r.analyte, value: r.value, unit: r.unit, referenceRange: r.reference_range, flag: r.flag })),
  };
}

export type LabReportDTO = {
  patient: { cardNo: number; fullName: string; sex: string | null; birthDate: string | null };
  requestedAt: string;
  /** When the last of these results was entered. */
  reportedAt: string;
  tests: { id: string; testName: string; results: LabOrderDetailDTO["results"] }[];
  /** Tests of the same visit that have no result yet. */
  waiting: number;
};

/** Every finished test of the visit this order belongs to, for the printed sheet. Null when nothing is finished (or not allowed: RLS). */
export async function getLabReport(orderId: string): Promise<LabReportDTO | null> {
  await getSession();
  const supabase = await createClient();
  const { data: order } = await supabase.from("cl_lab_orders").select("visit_id").eq("id", orderId).maybeSingle();
  if (!order) return null;
  const { data, error } = await supabase
    .from("cl_lab_orders")
    .select(
      "id, test_name, status, requested_at, cl_patients(card_no, full_name, sex, birth_date), cl_lab_results(analyte, value, unit, reference_range, flag, entered_at)",
    )
    .eq("visit_id", order.visit_id)
    .neq("status", "cancelled")
    .order("requested_at", { ascending: true })
    .order("id");
  if (error) throw new Error("lab_report_failed");
  const done = data.filter((o) => o.status === "completed" && o.cl_lab_results.length > 0);
  const patient = done[0]?.cl_patients;
  if (!patient) return null;
  const entered = done.flatMap((o) => o.cl_lab_results.map((r) => r.entered_at)).sort();
  return {
    patient: { cardNo: patient.card_no, fullName: patient.full_name, sex: patient.sex, birthDate: patient.birth_date },
    requestedAt: done[0].requested_at,
    reportedAt: entered[entered.length - 1],
    tests: done.map((o) => ({
      id: o.id,
      testName: o.test_name,
      results: [...o.cl_lab_results]
        .sort((a, b) => a.entered_at.localeCompare(b.entered_at))
        .map((r) => ({ analyte: r.analyte, value: r.value, unit: r.unit, referenceRange: r.reference_range, flag: r.flag })),
    })),
    waiting: data.filter((o) => o.status === "requested").length,
  };
}

export type EnterResultsResult = { ok: true } | { ok: false; code: "notAllowed" | "closed" | "duplicate" | "generic" };

export async function enterLabResults(input: {
  orderId: string;
  results: { analyte: string; value: string; unit: string; reference_range: string; flag: string }[];
}): Promise<EnterResultsResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cl_enter_lab_results", { p_order: input.orderId, p_results: input.results });
  if (!error) return { ok: true };
  const msg = error.message;
  const code = msg.includes("not_allowed")
    ? "notAllowed"
    : msg.includes("order_closed") || msg.includes("visit_closed")
      ? "closed"
      : msg.includes("duplicate key")
        ? "duplicate"
        : "generic";
  return { ok: false, code };
}
