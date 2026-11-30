"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/server/dal/session";
import { saveVisitNotes, type SaveNotesResult } from "@/server/dal/visit-notes";
import { visitNotesSchema } from "@/server/validation";

export async function saveNotes(input: unknown): Promise<SaveNotesResult | { ok: false; code: "invalid" }> {
  const parsed = visitNotesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  // Server Actions are public endpoints: re-check the session; row-level security re-checks the doctor role.
  await getSession();
  const result = await saveVisitNotes(parsed.data);
  if (result.ok) {
    revalidatePath(`/visits/${parsed.data.visitId}`);
    revalidatePath("/patients/[id]", "page");
  }
  return result;
}
