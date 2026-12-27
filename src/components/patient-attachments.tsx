"use client";

import { useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FileImage, FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { removeAttachment, saveAttachment } from "@/actions/attachments";
import { EmptyState } from "@/components/galmee/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ATTACHMENT_BUCKET,
  ATTACHMENT_KINDS,
  ATTACHMENT_MIMES,
  type AttachmentKind,
  attachmentPath,
  checkAttachment,
  formatBytes,
  PHOTO_MAX_SIDE,
  PHOTO_TARGET_BYTES,
} from "@/lib/attachments";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { isLocale, defaultLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/client";
import type { AttachmentDTO } from "@/server/dal/attachments";
import { steadily } from "@/lib/galmee/steady";

/** Shrinks a large photo on the phone (longest side 2000 px, JPEG) so uploads stay quick on a slow network. */
async function shrinkPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size <= PHOTO_TARGET_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob && blob.size < file.size ? blob : file;
}

export function PatientAttachments({
  patientId,
  tenantId,
  rows,
  canRemoveAny,
}: {
  patientId: string;
  tenantId: string;
  rows: AttachmentDTO[];
  /** Doctors may hide any file; others only their own within 24 hours (the database decides). */
  canRemoveAny: boolean;
}) {
  const t = useTranslations("attachments");
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : defaultLocale;
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<AttachmentKind>("lab");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const fail = (code: string) => setError(t(`error.${code}` as "error.generic"));

  const upload = () => {
    const picked = fileRef.current?.files?.[0];
    setError(null);
    setDone(false);
    if (!picked) return fail("pick");
    start(steadily(async () => {
      const blob = await shrinkPhoto(picked).catch(() => picked);
      const mime = blob.type || picked.type;
      const problem = checkAttachment({ type: mime, size: blob.size }, title);
      if (problem) return fail(problem);
      const path = attachmentPath(tenantId, patientId, crypto.randomUUID(), mime);
      if (!path) return fail("type");
      const { error: upErr } = await createClient().storage.from(ATTACHMENT_BUCKET).upload(path, blob, { contentType: mime, upsert: false });
      if (upErr) return fail("upload");
      const r = await saveAttachment({ patientId, path, kind, title: title.trim(), mime, bytes: blob.size });
      if (!r.ok) return fail(r.code);
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      setDone(true);
    }));
  };

  return (
    <div className="grid gap-3">
      {rows.length === 0 ? (
        <EmptyState icon={Paperclip} message={t("empty")} />
      ) : (
        <ul className="divide-y rounded-md border bg-card px-3">
          {rows.map((a) => {
            const Icon = a.mime === "application/pdf" ? FileText : FileImage;
            return (
              <li key={a.id} className="flex items-center gap-3 py-2.5">
                <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  {a.url ? (
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="block font-semibold break-words underline underline-offset-4">
                      {a.title}
                    </a>
                  ) : (
                    <span className="block font-semibold break-words">{a.title}</span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {t(`kind.${a.kind}` as "kind.other")} · {formatEthiopianDate(a.createdAt, locale)}
                    {a.bytes ? ` · ${formatBytes(a.bytes)}` : ""}
                  </span>
                </div>
                {canRemoveAny || a.mine ? (
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={t("remove", { title: a.title })}
                    className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-band"
                    onClick={() => {
                      if (!window.confirm(t("removeConfirm", { title: a.title }))) return;
                      start(steadily(async () => {
                        const r = await removeAttachment({ id: a.id, patientId });
                        if (!r.ok) fail(r.code);
                      }));
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <form
        className="grid gap-3 rounded-md border bg-card p-3"
        onSubmit={(e) => {
          e.preventDefault();
          upload();
        }}
      >
        <h3 className="font-semibold">{t("addTitle")}</h3>
        <div className="grid gap-1.5">
          <Label htmlFor="att-file">{t("file")}</Label>
          <input
            id="att-file"
            ref={fileRef}
            type="file"
            accept={ATTACHMENT_MIMES.join(",")}
            className="block w-full text-sm file:mr-3 file:h-11 file:rounded-md file:border file:bg-band file:px-3 file:font-semibold"
          />
          <p className="text-xs text-muted-foreground">{t("fileHint")}</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="att-kind">{t("kindLabel")}</Label>
          <select
            id="att-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as AttachmentKind)}
            className="h-11 rounded-md border bg-background px-3"
          >
            {ATTACHMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="att-title">{t("titleLabel")}</Label>
          <Input id="att-title" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} className="h-11" />
        </div>
        {error ? (
          <p className="text-sm font-semibold text-urgent" role="alert">
            {error}
          </p>
        ) : done ? (
          <p className="text-sm font-semibold text-money-in" role="status">
            {t("saved")}
          </p>
        ) : null}
        <Button type="submit" className="h-12" disabled={pending}>
          <Upload className="size-4" aria-hidden />
          {pending ? t("uploading") : t("upload")}
        </Button>
      </form>
    </div>
  );
}
