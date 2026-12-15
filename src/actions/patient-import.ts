"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_IMPORT_CHARS, planImport, type ImportPlan } from "@/lib/patient-import";
import { listPatientKeys, registerPatient } from "@/server/dal/patients";
import { getSession } from "@/server/dal/session";

export type ImportCheck = { ok: true; plan: ImportPlan } | { ok: false; error: "notAllowed" | "empty" | "noName" };
export type ImportDone =
  | { ok: true; added: { line: number; oldCard: string | null; cardNo: number; fullName: string }[]; failed: number[] }
  | { ok: false; error: "notAllowed" | "empty" | "noName" };

const input = z.object({ text: z.string().max(MAX_IMPORT_CHARS + 1000), importId: z.string().uuid() });

/** Same import id + same line → same client reference, so sending the batch again adds nobody twice. */
function rowRef(importId: string, line: number): string {
  const h = createHash("sha256").update(`${importId}:${line}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function allowedPlan(text: string): Promise<ImportCheck> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return { ok: false, error: "notAllowed" };
  const plan = planImport(text, await listPatientKeys());
  if (plan.columns.fullName < 0) return { ok: false, error: "noName" };
  if (plan.rows.length === 0 && plan.problems.length === 0) return { ok: false, error: "empty" };
  return { ok: true, plan };
}

/** Owners and managers: check a CSV file before anything is saved. */
export async function checkPatientImport(raw: unknown): Promise<ImportCheck> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "empty" };
  return allowedPlan(parsed.data.text);
}

/** Owners and managers: add the checked rows (the file is checked again here), one new card number each. */
export async function runPatientImport(raw: unknown): Promise<ImportDone> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "empty" };
  const checked = await allowedPlan(parsed.data.text);
  if (!checked.ok) return checked;
  const added: { line: number; oldCard: string | null; cardNo: number; fullName: string }[] = [];
  const failed: number[] = [];
  for (const r of checked.plan.rows) {
    const result = await registerPatient({
      fullName: r.fullName,
      phone: r.phone ?? undefined,
      sex: r.sex ?? undefined,
      age: r.age ?? undefined,
      address: r.address ?? undefined,
      clientRef: rowRef(parsed.data.importId, r.line),
    });
    if (result.ok) added.push({ line: r.line, oldCard: r.oldCard, cardNo: result.cardNo, fullName: r.fullName });
    else failed.push(r.line);
  }
  revalidatePath("/patients");
  return { ok: true, added, failed };
}
