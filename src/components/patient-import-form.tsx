"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Download, FileUp } from "lucide-react";
import { checkPatientImport, runPatientImport, type ImportCheck, type ImportDone } from "@/actions/patient-import";
import { Button } from "@/components/ui/button";
import { steadily } from "@/lib/galmee/steady";
import { MAX_IMPORT_CHARS, MAX_IMPORT_ROWS } from "@/lib/patient-import";

function csvCell(v: string | number | null): string {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Pick a CSV saved from Excel, see what will be added and why rows are left out, then add them in one go. */
export function PatientImportForm() {
  const t = useTranslations("patientImport");
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [importId] = useState(() => crypto.randomUUID());
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [done, setDone] = useState<ImportDone | null>(null);
  const [tooBig, setTooBig] = useState(false);
  const [pending, start] = useTransition();

  function onFile(file: File | undefined) {
    setCheck(null);
    setDone(null);
    setTooBig(false);
    if (!file) return;
    if (file.size > MAX_IMPORT_CHARS * 4) return setTooBig(true);
    file.text().then((body) => {
      if (body.length > MAX_IMPORT_CHARS) return setTooBig(true);
      setText(body);
      start(steadily(async () => setCheck(await checkPatientImport({ text: body, importId }))));
    });
  }

  function download(rows: Extract<ImportDone, { ok: true }>["added"]) {
    const lines = [[t("csvOld"), t("csvNew"), t("csvName")].join(","), ...rows.map((r) => [csvCell(r.oldCard), csvCell(r.cardNo), csvCell(r.fullName)].join(","))];
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "new-card-numbers.csv" });
    a.click();
    URL.revokeObjectURL(url);
  }

  if (done?.ok) {
    return (
      <div className="grid gap-3">
        <p role="status" className="rounded-md border border-primary/30 bg-accent px-3 py-2 font-medium">
          {t("added", { count: done.added.length })}
          {done.failed.length > 0 ? ` ${t("failed", { lines: done.failed.join(", ") })}` : ""}
        </p>
        {done.added.length > 0 ? (
          <>
            <Button type="button" variant="outline" className="h-11 w-fit" onClick={() => download(done.added)}>
              <Download aria-hidden />
              {t("download")}
            </Button>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-1 pr-2 font-medium">{t("csvOld")}</th>
                  <th scope="col" className="py-1 pr-2 font-medium">{t("csvNew")}</th>
                  <th scope="col" className="py-1 font-medium">{t("csvName")}</th>
                </tr>
              </thead>
              <tbody>
                {done.added.map((r) => (
                  <tr key={r.line} className="border-b last:border-0">
                    <td className="num py-1 pr-2">{r.oldCard ?? "–"}</td>
                    <td className="num py-1 pr-2 font-semibold">{r.cardNo}</td>
                    <td className="py-1 break-words">{r.fullName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-file`} className="text-sm font-medium">{t("file")}</label>
        <input
          id={`${id}-file`}
          type="file"
          accept=".csv,text/csv"
          className="block w-full text-sm file:mr-3 file:h-11 file:rounded-md file:border file:bg-card file:px-4 file:font-semibold"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <p className="text-xs text-muted-foreground">{t("fileHelp", { max: MAX_IMPORT_ROWS })}</p>
      </div>
      {tooBig ? <p role="alert" className="text-sm font-medium text-destructive">{t("tooBig")}</p> : null}
      {pending && !check ? <p className="text-sm text-muted-foreground">{t("checking")}</p> : null}
      {check && !check.ok ? <p role="alert" className="text-sm font-medium text-destructive">{t(`error.${check.error}`)}</p> : null}
      {check?.ok ? (
        <div className="grid gap-3">
          <p className="font-semibold">{t("willAdd", { count: check.plan.rows.length })}</p>
          {check.plan.columns.oldCard < 0 ? <p className="text-sm text-muted-foreground">{t("noOldCard")}</p> : null}
          {check.plan.tooMany ? <p className="text-sm text-warn">{t("tooMany", { max: MAX_IMPORT_ROWS })}</p> : null}
          {check.plan.problems.length > 0 ? (
            <details className="rounded-md border p-3 text-sm">
              <summary className="cursor-pointer font-medium">{t("leftOut", { count: check.plan.problems.length })}</summary>
              <ul className="mt-2 grid gap-0.5">
                {check.plan.problems.slice(0, 100).map((p) => (
                  <li key={p.line}>{t("problemLine", { line: p.line })} {t(`problem.${p.problem}`)}</li>
                ))}
              </ul>
            </details>
          ) : null}
          {check.plan.rows.length > 0 ? (
            <Button
              type="button"
              size="lg"
              className="h-12 w-fit"
              disabled={pending}
              onClick={() => start(steadily(async () => setDone(await runPatientImport({ text, importId }))))}
            >
              <FileUp aria-hidden />
              {pending ? t("adding") : t("add", { count: check.plan.rows.length })}
            </Button>
          ) : null}
          {done && !done.ok ? <p role="alert" className="text-sm font-medium text-destructive">{t(`error.${done.error}`)}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
