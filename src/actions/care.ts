"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readVitals, VITAL_FIELDS } from "@/lib/vitals";
import { addAlert, addVitals, endAlert, strikeVitals, type CareResult } from "@/server/dal/care";
import { getSession } from "@/server/dal/session";

const alertSchema = z
  .object({ patientId: z.string().uuid(), kind: z.enum(["allergy", "condition", "none_known"]), label: z.string().trim().max(120), detail: z.string().trim().max(200) })
  .refine((v) => v.kind === "none_known" || v.label.length >= 2);
const INVALID: CareResult = { ok: false, code: "invalid" };

/** Doctors only; the database checks the role again. */
export async function saveAlert(input: unknown): Promise<CareResult> {
  const parsed = alertSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  await getSession();
  const result = await addAlert(parsed.data);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function removeAlert(id: unknown): Promise<CareResult> {
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return INVALID;
  await getSession();
  const result = await endAlert(parsed.data);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

const vitalsSchema = z.object({ visitId: z.string().uuid(), clientRef: z.string().uuid(), typed: z.partialRecord(z.enum(VITAL_FIELDS), z.string().max(8)) });

/** Anyone with a clinical role; the database checks the role and the limits again. */
export async function saveVitals(input: unknown): Promise<CareResult> {
  const parsed = vitalsSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const read = readVitals(parsed.data.typed);
  if (!read.ok) return INVALID;
  await getSession();
  const result = await addVitals({ visitId: parsed.data.visitId, clientRef: parsed.data.clientRef, values: read.values });
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function removeVitals(id: unknown): Promise<CareResult> {
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return INVALID;
  await getSession();
  const result = await strikeVitals(parsed.data);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
