"use client";

import { useEffect, useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/i18n/config";
import { CERTIFICATE_KINDS, REST_MAX_DAYS, restDays, restUntil, type CertificateKind } from "@/lib/certificate";
import { formatEthiopianDate } from "@/lib/ethiopian-date";

const BLANK = "……………………";

/**
 * A medical certificate for an employer or a school. The diagnosis is left out unless the doctor ticks it,
 * because the paper goes to other people. Nothing typed here is saved.
 */
export function CertificatePaper({
  clinicName,
  dateLabel,
  patientName,
  facts,
  visitDate,
  diagnosis,
  doctorId,
  doctorName,
}: {
  clinicName: string;
  dateLabel: string;
  patientName: string;
  facts: { label: string; value: string }[];
  visitDate: string;
  diagnosis: string | null;
  doctorId: string;
  doctorName: string;
}) {
  const t = useTranslations("certificate");
  const locale = useLocale() as Locale;
  const uid = useId();
  const [kind, setKind] = useState<CertificateKind>("rest");
  const [daysText, setDaysText] = useState("3");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [registration, setRegistration] = useState("");
  const [showDiagnosis, setShowDiagnosis] = useState(false);
  const days = restDays(daysText);
  const ready = kind !== "rest" || days !== null;

  // Same number as on the prescriptions: kept on this phone, per doctor.
  const key = `galmee_rx_registration:${doctorId}`;
  useEffect(() => {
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
  const date = (iso: string) => `${formatEthiopianDate(iso, locale)} (${iso})`;
  const statement =
    kind === "rest"
      ? t("restText", { days: days ?? 0, from: date(visitDate), until: date(restUntil(visitDate, days ?? 1)) })
      : t(kind === "fit" ? "fitText" : "attendedText");

  return (
    <div className="grid gap-6">
      <section className="grid gap-4 rounded-md border bg-card p-4 print:hidden" aria-labelledby={`${uid}-fill`}>
        <div className="grid gap-1">
          <h1 id={`${uid}-fill`} className="text-[1.5625rem] leading-tight font-bold">
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("notSaved")}</p>
        </div>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-medium">{t("kind")}</legend>
          {CERTIFICATE_KINDS.map((k) => (
            <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="radio" name={`${uid}-kind`} checked={kind === k} onChange={() => setKind(k)} className="size-5 shrink-0 accent-primary" />
              {t(`kinds.${k}`)}
            </label>
          ))}
        </fieldset>
        {kind === "rest" ? (
          <div className="grid gap-2">
            <Label htmlFor={`${uid}-days`}>{t("days")}</Label>
            <Input
              id={`${uid}-days`}
              value={daysText}
              maxLength={3}
              inputMode="numeric"
              autoComplete="off"
              className="num max-w-32"
              aria-invalid={days === null || undefined}
              aria-describedby={`${uid}-days-hint`}
              onChange={(e) => setDaysText(e.target.value)}
            />
            <p id={`${uid}-days-hint`} className={days === null ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
              {t("daysHint", { max: REST_MAX_DAYS })}
            </p>
          </div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label htmlFor={`${uid}-to`}>
              {t("to")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
            </Label>
            <Input id={`${uid}-to`} value={to} maxLength={120} autoComplete="off" placeholder={t("toExample")} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor={`${uid}-reg`}>
              {t("registration")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
            </Label>
            <Input id={`${uid}-reg`} value={registration} maxLength={40} autoComplete="off" onChange={(e) => setRegistration(e.target.value)} />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${uid}-note`}>
            {t("note")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
          </Label>
          <Textarea id={`${uid}-note`} value={note} rows={2} maxLength={600} onChange={(e) => setNote(e.target.value)} />
        </div>
        {diagnosis ? (
          <div className="grid gap-1">
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={showDiagnosis}
                onChange={(e) => setShowDiagnosis(e.target.checked)}
                className="size-5 shrink-0 accent-primary"
                aria-describedby={`${uid}-private`}
              />
              {t("showDiagnosis")}
            </label>
            <p id={`${uid}-private`} className="text-sm text-muted-foreground">
              {t("showDiagnosisHint")}
            </p>
          </div>
        ) : null}
        <Button type="button" className="h-12" disabled={!ready} onClick={print}>
          <Printer aria-hidden />
          {t("print")}
        </Button>
      </section>

      {/* An unfinished form prints nothing, also from the browser's own print menu. */}
      <article className={`letter-paper grid gap-6 rounded-md border bg-white p-6 text-[0.9375rem] leading-relaxed text-black ${ready ? "" : "hidden"}`}>
        <header className="grid gap-1 border-b-2 border-black pb-3">
          <p className="text-xl font-bold break-words">{clinicName}</p>
          <div className="flex flex-wrap justify-between gap-x-4 text-sm">
            <h2 className="font-bold tracking-wide uppercase">{t("title")}</h2>
            <span>{dateLabel}</span>
          </div>
        </header>
        <p className="font-semibold break-words">{to.trim() ? t("toLine", { to: to.trim() }) : t("toAll")}</p>
        <section className="grid gap-1" aria-label={t("patient")}>
          <p className="text-lg font-bold break-words">{patientName}</p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
            {[...facts, ...(showDiagnosis && diagnosis ? [{ label: t("diagnosis"), value: diagnosis }] : [])].map((f) => (
              <div key={f.label} className="contents">
                <dt className="font-semibold">{f.label}</dt>
                <dd className="num break-words whitespace-pre-line">{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="grid min-h-28 content-start gap-3">
          <p>{t("examined", { date: date(visitDate) })}</p>
          <p className="font-semibold">{statement}</p>
          {note.trim() ? <p className="break-words whitespace-pre-line">{note.trim()}</p> : null}
        </section>
        <footer className="grid break-inside-avoid grid-cols-2 gap-6 pt-8">
          <div className="grid content-start gap-1">
            <span className="border-t border-black pt-1 font-semibold break-words">{doctorName}</span>
            <span className="text-sm">{t("signature")}</span>
            <span className="text-sm">
              {t("registrationShort")} <span className="num">{registration.trim() || BLANK}</span>
            </span>
          </div>
          <div className="grid content-start gap-1">
            <span className="border-t border-black pt-1">&nbsp;</span>
            <span className="text-sm">{t("stamp")}</span>
          </div>
        </footer>
      </article>
    </div>
  );
}
