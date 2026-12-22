"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { findSamePatients, registerPatient, updatePatient, type SamePatientDTO } from "@/server/dal/patients";
import { getSession } from "@/server/dal/session";
import { formToObject, patientEditSchema, patientSchema } from "@/server/validation";

export type PatientFormState =
  | {
      error?: "errorName" | "errorPhone" | "errorAge" | "errorGeneric";
      /** Someone with this phone or name already has a card: asked once, before anything is saved. */
      same?: { key: string; patients: SamePatientDTO[] };
    }
  | undefined;

const FIELDS = ["fullName", "phone", "sex", "age", "address", "clientRef"] as const;

function fieldError(field: PropertyKey | undefined): NonNullable<PatientFormState> {
  return { error: field === "phone" ? "errorPhone" : field === "age" ? "errorAge" : field === "fullName" ? "errorName" : "errorGeneric" };
}

export async function addPatient(_prev: PatientFormState, formData: FormData): Promise<PatientFormState> {
  const parsed = patientSchema.safeParse(formToObject(formData, FIELDS));
  if (!parsed.success) return fieldError(parsed.error.issues[0]?.path[0]);
  // Server Actions are public endpoints: re-check the session here, not only on the page.
  await getSession();
  // The answer "register anyway" counts only for the name and phone it was given for.
  const key = `${parsed.data.fullName.toLowerCase()}|${parsed.data.phone ?? ""}`;
  if (formData.get("sameKey") !== key) {
    const patients = await findSamePatients(parsed.data);
    if (patients.length > 0) return { same: { key, patients } };
  }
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
