"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ATTACHMENT_KINDS, ATTACHMENT_MAX_BYTES, ATTACHMENT_MIMES } from "@/lib/attachments";
import { type AttachmentResult, hideAttachment, recordAttachment } from "@/server/dal/attachments";

const recordSchema = z.object({
  patientId: z.uuid(),
  path: z.string().max(200),
  kind: z.enum(ATTACHMENT_KINDS),
  title: z.string().trim().min(1).max(160),
  mime: z.enum(ATTACHMENT_MIMES as [string, ...string[]]),
  bytes: z.number().int().positive().max(ATTACHMENT_MAX_BYTES),
});

export async function saveAttachment(input: unknown): Promise<AttachmentResult> {
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "generic" };
  const result = await recordAttachment(parsed.data);
  if (result.ok) revalidatePath(`/patients/${parsed.data.patientId}`);
  return result;
}

export async function removeAttachment(input: unknown): Promise<AttachmentResult> {
  const parsed = z.object({ id: z.uuid(), patientId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "not_found" };
  const result = await hideAttachment(parsed.data.id);
  if (result.ok) revalidatePath(`/patients/${parsed.data.patientId}`);
  return result;
}
