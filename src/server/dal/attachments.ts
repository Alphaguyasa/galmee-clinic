import "server-only";
import { ATTACHMENT_BUCKET, type AttachmentErrorCode, attachmentErrorCode, pathBelongs } from "@/lib/attachments";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

export type AttachmentDTO = {
  id: string;
  title: string;
  kind: string;
  mime: string;
  bytes: number | null;
  createdAt: string;
  /** Short-lived link to open the file (10 minutes). */
  url: string | null;
  mine: boolean;
};

/**
 * Files on one patient's card, newest first, for doctors and lab staff (the database returns nothing to anyone
 * else). `enabled` is false while the attachments change is not in the database, so the screen hides the card.
 */
export async function listAttachments(patientId: string): Promise<{ enabled: boolean; rows: AttachmentDTO[] }> {
  const { userId } = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cl_attachments")
    .select("id, title, kind, mime_type, bytes, created_at, storage_path, uploaded_by")
    .eq("patient_id", patientId)
    .is("removed_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return { enabled: false, rows: [] };
  const signed = data.length
    ? await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUrls(data.map((r) => r.storage_path), 600)
    : { data: [], error: null };
  // read-ok: a file without a link is listed and says it cannot be opened now.
  const urls = new Map((signed.data ?? []).filter((s) => s.signedUrl && s.path).map((s) => [s.path!, s.signedUrl]));
  return {
    enabled: true,
    rows: data.map((r) => ({
      id: r.id,
      title: r.title,
      kind: r.kind,
      mime: r.mime_type ?? "application/octet-stream",
      bytes: r.bytes,
      createdAt: r.created_at,
      url: urls.get(r.storage_path) ?? null,
      mine: r.uploaded_by === userId,
    })),
  };
}

export type AttachmentResult = { ok: true } | { ok: false; code: AttachmentErrorCode };

/** Records a file the browser has just uploaded to this clinic's folder for this patient. */
export async function recordAttachment(input: {
  patientId: string;
  path: string;
  kind: string;
  title: string;
  mime: string;
  bytes: number;
}): Promise<AttachmentResult> {
  const { tenant } = await getSession();
  if (!pathBelongs(input.path, tenant.id, input.patientId)) return { ok: false, code: "not_found" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cl_add_attachment", {
    p_patient: input.patientId,
    p_path: input.path,
    p_kind: input.kind,
    p_title: input.title,
    p_mime: input.mime,
    p_bytes: input.bytes,
  });
  return error ? { ok: false, code: attachmentErrorCode(error.message, error.code) } : { ok: true };
}

/** Hides a file from the card (the uploader within 24 hours, or a doctor); the file itself is kept. */
export async function hideAttachment(id: string): Promise<AttachmentResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cl_remove_attachment", { p_id: id });
  return error ? { ok: false, code: attachmentErrorCode(error.message, error.code) } : { ok: true };
}
