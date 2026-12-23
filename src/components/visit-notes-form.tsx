"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveNotes } from "@/actions/visit-notes";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { steadily } from "@/lib/galmee/steady";

export type NoteFields = { complaint: string; findings: string; diagnosis: string; treatment: string };

const FIELDS: { key: keyof NoteFields; max: number; rows: number }[] = [
  { key: "complaint", max: 2000, rows: 2 },
  { key: "findings", max: 4000, rows: 3 },
  { key: "diagnosis", max: 2000, rows: 2 },
  { key: "treatment", max: 4000, rows: 3 },
];

const ERROR_KEYS: Record<string, string> = {
  notAllowed: "notesErrorNotAllowed",
  cancelled: "notesErrorCancelled",
  notFound: "notesErrorGeneric",
  invalid: "notesErrorTooLong",
};

/**
 * The doctor's notes for one visit: complaint, findings, diagnosis, treatment.
 * Only rendered for doctors; the database refuses everyone else too.
 */
export function VisitNotesForm({
  visitId,
  initial,
  savedLabel,
}: {
  visitId: string;
  initial: NoteFields;
  savedLabel: string | null;
}) {
  const t = useTranslations("visit");
  const uid = useId();
  const [values, setValues] = useState<NoteFields>(initial);
  const [saved, setSaved] = useState<NoteFields>(initial);
  const [status, setStatus] = useState<string | null>(savedLabel);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = FIELDS.some(({ key }) => values[key] !== saved[key]);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(steadily(async () => {
          setError(null);
          const res = await saveNotes({ visitId, ...values });
          if (res.ok) {
            setSaved(values);
            setStatus(t("notesSavedNow"));
          } else {
            setError(t(ERROR_KEYS[res.code] ?? "notesErrorGeneric"));
          }
        }));
      }}
    >
      {FIELDS.map(({ key, max, rows }) => (
        <div key={key} className="grid gap-2">
          <Label htmlFor={`${uid}-${key}`}>{t(`notes.${key}`)}</Label>
          <Textarea
            id={`${uid}-${key}`}
            value={values[key]}
            rows={rows}
            maxLength={max}
            onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
          />
        </div>
      ))}

      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-12" disabled={pending || !dirty}>
          {pending ? t("notesSaving") : t("notesSave")}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {dirty ? t("notesUnsaved") : status}
        </p>
      </div>
    </form>
  );
}
