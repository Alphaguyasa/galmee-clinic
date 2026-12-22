"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { registerPatient, updatePatient } from "@/server/dal/patients";
import { getSession } from "@/server/dal/session";
import { formToObject, patientEditSchema, patientSchema } from "@/server/validation";

export type PatientFormState = { error?: "errorName" | "errorPhone" | "errorAge" | "errorGeneric" } | undefined;

const FIELDS = ["fullName", "phone", "sex", "age", "address", "clientRef"] as const;

function fieldError(field: PropertyKey | undefined): NonNullable<PatientFormState> {
  return { error: field === "phone" ? "errorPhone" : field === "age" ? "errorAge" : field === "fullName" ? "errorName" : "errorGeneric" };
}

export async function addPatient(_prev: PatientFormState, formData: FormData): Promise<PatientFormState> {
  const parsed = patientSchema.safeParse(formToObject(formData, FIELDS));
  if (!parsed.success) return fieldError(parsed.error.issues[0]?.path[0]);
  // Server Actions are public endpoints: re-check the session here, not only on the page.
  await getSession();
  const result = await registerPatient(parsed.data);
  if (!result.ok) return { error: "errorGeneric" };
  revalidatePath("/patients");
  redirect(`/patients?q=${result.cardNo}&new=${result.cardNo}`);
}

/** Corrects a patient's details; every field on the form is saved, an emptied one is cleared. */
export async function editPatient(_prev: PatientFormState, formData: FormData): Promise<PatientFormState> {
  const parsed = patientEditSchema.safeParse(formToObject(formData, ["patientId", ...FIELDS]));
  if (!parsed.success) return fieldError(parsed.error.issues[0]?.path[0]);
  await getSession();
  if (!(await updatePatient(parsed.data))) return { error: "errorGeneric" };
  revalidatePath("/");
  revalidatePath("/patients");
  revalidatePath(`/patients/${parsed.data.patientId}`);
  redirect(`/patients/${parsed.data.patientId}`);
}
