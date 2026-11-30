"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Fact = { label: string; value: string };
type LabLine = { test: string; result: string; range: string; flag: string };

/**
 * The referral letter: the doctor types where the patient goes and why, then
 * prints. Those two fields live only on the paper; nothing typed here is saved.
 */
export function ReferralLetter({
  clinicName,
  dateLabel,
  patientName,
  facts,
  clinical,
  services,
  labLines,
  doctorName,
}: {
  clinicName: string;
  dateLabel: string;
  patientName: string;
  facts: Fact[];
  clinical: Fact[];
  services: string[];
  labLines: LabLine[];
  doctorName: string;
}) {
  const t = useTranslations("referral");
  const uid = useId();
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");

  return (
    <div className="grid gap-6">
      <section
        className="grid gap-4 rounded-md border bg-card p-4 print:hidden"
        aria-labelledby={`${uid}-fill`}
      >
        <div className="grid gap-1">
          <h1
            id={`${uid}-fill`}
            className="text-[1.5625rem] leading-tight font-bold"
          >
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("notSaved")}</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${uid}-to`}>{t("to")}</Label>
          <Input
            id={`${uid}-to`}
            value={to}
            maxLength={160}
            onChange={(e) => setTo(e.target.value)}
            placeholder={t("toExample")}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${uid}-reason`}>{t("reason")}</Label>
          <Textarea
            id={`${uid}-reason`}
            value={reason}
            rows={3}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <Button type="button" className="h-12" onClick={() => window.print()}>
          <Printer aria-hidden />
          {t("print")}
        </Button>
      </section>

      <article className="letter-paper grid gap-5 print:gap-3 rounded-md border bg-white p-6 text-[0.9375rem] leading-relaxed text-black">
        <header className="grid gap-1 border-b-2 border-black pb-3">
          <p className="text-xl font-bold break-words">{clinicName}</p>
          <p className="text-sm">{dateLabel}</p>
        </header>

        <div className="grid gap-1">
          <h2 className="text-lg font-bold uppercase tracking-wide">
            {t("letterHeading")}
          </h2>
          <p>
            <span className="font-semibold">{t("toLine")}</span>{" "}
            {to.trim() || "……………………………………………"}
          </p>
        </div>

        <p>{t("opening")}</p>

        <section className="grid gap-1" aria-label={t("patient")}>
          <p className="text-lg font-bold break-words">{patientName}</p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
            {facts.map((f) => (
              <div key={f.label} className="contents">
                <dt className="font-semibold">{f.label}</dt>
                <dd className="num break-words">{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {reason.trim() ? (
          <section className="grid gap-1">
            <h3 className="font-bold">{t("reason")}</h3>
            <p className="whitespace-pre-line break-words">{reason.trim()}</p>
          </section>
        ) : null}

        {clinical.map((c) => (
          <section key={c.label} className="grid gap-1">
            <h3 className="font-bold">{c.label}</h3>
            <p className="whitespace-pre-line break-words">{c.value}</p>
          </section>
        ))}

        {labLines.length > 0 ? (
          <section className="grid gap-1">
            <h3 className="font-bold">{t("labResults")}</h3>
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="border-b border-black text-left">
                  <th className="py-1 pr-2 font-semibold">{t("test")}</th>
                  <th className="py-1 pr-2 font-semibold">{t("result")}</th>
                  <th className="py-1 pr-2 font-semibold">{t("range")}</th>
                  <th className="w-[18%] py-1 font-semibold">{t("flag")}</th>
                </tr>
              </thead>
              <tbody>
                {labLines.map((l, i) => (
                  <tr key={i} className="border-b border-neutral-300 align-top">
                    <td className="py-1 pr-2 break-words">{l.test}</td>
                    <td className="num py-1 pr-2 break-words">{l.result}</td>
                    <td className="num py-1 pr-2 break-words">{l.range}</td>
                    <td className="py-1 font-semibold">{l.flag}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {services.length > 0 ? (
          <section className="grid gap-1">
            <h3 className="font-bold">{t("servicesDone")}</h3>
            <p className="break-words">{services.join(", ")}</p>
          </section>
        ) : null}

        <footer className="grid break-inside-avoid gap-8">
          <p>{t("closing")}</p>
          <div className="grid grid-cols-2 gap-6 pt-6">
            <div className="grid gap-1">
              <span className="border-t border-black pt-1 font-semibold break-words">
                {doctorName}
              </span>
              <span className="text-sm">{t("signature")}</span>
            </div>
            <div className="grid gap-1">
              <span className="border-t border-black pt-1">&nbsp;</span>
              <span className="text-sm">{t("stamp")}</span>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
