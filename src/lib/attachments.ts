/**
 * Files on the patient card: what may be uploaded, where it goes in storage, and the screen's error codes.
 * The bucket and the database check the same rules again; this only stops a doomed upload early.
 */
export const ATTACHMENT_BUCKET = "cl-attachments";
export const ATTACHMENT_KINDS = ["lab", "imaging", "referral", "record", "other"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];
export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
/** Photos larger than this are shrunk on the phone before upload. */
export const PHOTO_TARGET_BYTES = 1.5 * 1024 * 1024;
export const PHOTO_MAX_SIDE = 2000;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
export const ATTACHMENT_MIMES = Object.keys(EXT);

export type AttachmentErrorCode = "type" | "size" | "title" | "not_permitted" | "upload" | "missing" | "not_found" | "unavailable" | "generic";

export function attachmentExt(mime: string): string | null {
  return EXT[mime] ?? null;
}

/** Checks a file before upload; returns an error code or null. */
export function checkAttachment(file: { type: string; size: number }, title: string): AttachmentErrorCode | null {
  if (!attachmentExt(file.type)) return "type";
  if (file.size <= 0 || file.size > ATTACHMENT_MAX_BYTES) return "size";
  const t = title.trim();
  if (t.length < 1 || t.length > 160) return "title";
  return null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** "<tenant>/<patient>/<file uuid>.<ext>", the only shape the bucket accepts. */
export function attachmentPath(tenantId: string, patientId: string, fileId: string, mime: string): string | null {
  const ext = attachmentExt(mime);
  if (!ext || ![tenantId, patientId, fileId].every((x) => UUID.test(x))) return null;
  return `${tenantId}/${patientId}/${fileId}.${ext}`;
}

/** True when `path` belongs to this clinic and this patient (checked on the server before recording). */
export function pathBelongs(path: string, tenantId: string, patientId: string): boolean {
  const m = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(jpg|png|webp|pdf)$/.exec(path);
  return Boolean(m && m[1] === tenantId && m[2] === patientId && UUID.test(m[3]));
}

export function attachmentErrorCode(message: string | null | undefined, code?: string | null): AttachmentErrorCode {
  const m = message ?? "";
  if (m.includes("not_permitted") || code === "42501") return "not_permitted";
  if (m.includes("file_missing")) return "missing";
  if (m.includes("patient_not_found") || m.includes("not_found")) return "not_found";
  if (code === "PGRST202" || code === "42703" || code === "42883" || /could not find the function|does not exist/i.test(m)) return "unavailable";
  return "generic";
}

export function formatBytes(n: number): string {
  const mb = n / (1024 * 1024);
  const fmt = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
  return mb >= 0.1 ? `${fmt.format(mb)} MB` : `${fmt.format(Math.max(1, Math.round(n / 1024)))} KB`;
}
