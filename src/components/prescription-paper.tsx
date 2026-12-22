"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Printer, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { prescriptionLines, RX_MAX_LINES } from "@/lib/prescription";

const BLANK = "……………………";

/**
 * A prescription for any pharmacy: starts from the treatment in the visit notes, one medicine per line,
 * can be corrected here and is printed for the doctor to sign. What is typed here is not saved.
 */
export function PrescriptionPaper({
  clinicName,
  dateLabel,
  patientName,
  facts,
  treatment,
  diagnosis,
  doctorId,
  doctorName,
  warning,
  measuredWeight,
}: {
  clinicName: string;
  dateLabel: string;
  patientName: string;
  facts: { label: string; value: string }[];
  treatment: string;
  diagnosis: string | null;
  doctorId: string;
  doctorName: string;
  /** The patient's allergies, or that nobody asked, above the box where the medicines are written. */
  warning: string | null;
  /** The weight taken at this visit, or empty. */
  measuredWeight: string;
}) {
  const t = useTranslations("prescription");
  const uid = useId();
  const [text, setText] = useState(treatment);
  const [weight, setWeight] = useState(measuredWeight);
  const [registration, setRegistration] = useState("");
  const [showDiagnosis, setShowDiagnosis] = useState(false);
  const lines = prescriptionLines(text);
  const tooMany = lines.length > RX_MAX_LINES;

  // The doctor's own registration number is the same on every paper: kept on this phone, per doctor.
  const key = `galmee_rx_registration:${doctorId}`;
  useEffect(() => {
    // After the first paint, so the server and the browser draw the same page first.
    const timer = setTimeout(() => {
      try {
        setRegistration((now) => now || (localStorage.getItem(key) ?? ""));
      } catch {
        // No storage on this phone: the doctor types it.
      }
    });
    return () => clearTimeout(timer);
  }, [key]);
  const print = () => {
    try {
      localStorage.setItem(key, registration.trim());
    } catch {
      // Printing matters more than remembering the number.
    }
    window.print();
  };

  return (
    <div className="grid gap-6">
      <section className="grid gap-4 rounded-md border bg-card p-4 print:hidden" aria-labelledby={`${uid}-fill`}>
        <div className="grid gap-1">
          <h1 id={`${uid}-fill`} className="text-[1.5625rem] leading-tight font-bold">
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("notSaved")}</p>
        </div>
        {warning ? (
          <p className="flex items-start gap-2 rounded-md border-2 border-destructive p-3 font-bold text-destructive">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {warning}
          </p>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor={`${uid}-text`}>{t("medicines")}</Label>
          <Textarea
            id={`${uid}-text`}
            value={text}
            rows={6}
            maxLength={4000}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("medicinesExample")}
            aria-describedby={`${uid}-hint`}
          />
          <p id={`${uid}-hint`} className="text-sm text-muted-foreground">
            {t("medicinesHint")}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${uid}-weight`}>
              {t("weight")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
            </Label>
            <Input id={`${uid}-weight`} value={weight} maxLength={6} inputMode="decimal" className="num max-w-32" onChange={(e) => setWeight(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${uid}-reg`}>
              {t("registration")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
            </Label>
            <Input id={`${uid}-reg`} value={registration} maxLength={40} autoComplete="off" onChange={(e) => setRegistration(e.target.value)} />
          </div>
        </div>
        {diagnosis ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
            <input type="checkbox" checked={showDiagnosis} onChange={(e) => setShowDiagnosis(e.target.checked)} className="size-5 shrink-0 accent-primary" />
            {t("showDiagnosis")}
          </label>
        ) : null}
        {tooMany ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t("tooMany", { max: RX_MAX_LINES })}
          </p>
        ) : null}
        <Button type="button" className="h-12" disabled={lines.length === 0 || tooMany} onClick={print}>
          <Printer aria-hidden />
          {t("print")}
        </Button>
      </section>

      <article className="letter-paper grid gap-5 rounded-md border bg-white p-6 text-[0.9375rem] leading-relaxed text-black print:gap-4">
        <header className="grid gap-1 border-b-2 border-black pb-3">
          <p className="text-xl font-bold break-words">{clinicName}</p>
          <div className="flex flex-wrap justify-between gap-x-4 text-sm">
            <h2 className="font-bold tracking-wide uppercase">{t("title")}</h2>
            <span>{dateLabel}</span>
          </div>
        </header>
        <section className="grid gap-1" aria-label={t("patient")}>
          <p className="text-lg font-bold break-words">{patientName}</p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
            {[
              ...facts,
              ...(weight.trim() ? [{ label: t("weightShort"), value: `${weight.trim()} kg` }] : []),
              ...(showDiagnosis && diagnosis ? [{ label: t("diagnosis"), value: diagnosis }] : []),
            ].map((f) => (
              <div key={f.label} className="contents">
                <dt className="font-semibold">{f.label}</dt>
                <dd className="num break-words whitespace-pre-line">{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="grid min-h-40 content-start gap-3" aria-label={t("medicines")}>
          <p aria-hidden className="text-2xl font-bold">
            ℞
          </p>
          <ol className="grid gap-3">
            {lines.map((l, i) => (
              <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
                <span className="num font-semibold">{i + 1}.</span>
                <span className="break-words">{l}</span>
              </li>
            ))}
          </ol>
        </section>
        <footer className="grid break-inside-avoid grid-cols-2 gap-6 pt-6">
          <div className="grid content-start gap-1">
            <span className="border-t border-black pt-1 font-semibold break-words">{doctorName}</span>
            <span className="text-sm">{t("signature")}</span>
            <span className="text-sm">
              {t("registrationShort")} <span className="num">{registration.trim() || BLANK}</span>
            </span>
          </div>
          <div className="grid content-start gap-1">
            <span className="border-t border-black pt-1">&nbsp;</span>
            <span className="text-sm">{t("dispenser")}</span>
          </div>
        </footer>
      </article>
    </div>
  );
}
