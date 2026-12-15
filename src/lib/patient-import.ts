/**
 * Moving a clinic's card book or Excel list in: CSV text (saved from Excel) → checked rows. Each row becomes a patient
 * with a new card number; the old card number is kept on the result list so folders can be relabelled.
 */
export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_CHARS = 200_000;

export type ImportRow = {
  line: number;
  fullName: string;
  phone: string | null;
  sex: "female" | "male" | null;
  age: number | null;
  address: string | null;
  oldCard: string | null;
};
export type ImportProblem = "name" | "phone" | "sex" | "age" | "duplicateInFile" | "alreadyAPatient";
export type ImportPlan = {
  rows: ImportRow[];
  problems: { line: number; problem: ImportProblem }[];
  tooMany: boolean;
  columns: Record<"fullName" | "phone" | "sex" | "age" | "address" | "oldCard", number>;
};

/** Splits CSV text into rows of cells (RFC 4180 quotes; comma, semicolon or tab, whichever the first line uses). */
export function parseCsv(text: string): string[][] {
  const body = text.replace(/^﻿/, "");
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const counts = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length - 1] as const);
  const delimiter = counts.reduce((best, c) => (c[1] > best[1] ? c : best), counts[0])[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const HEADERS: Record<keyof ImportPlan["columns"], string[]> = {
  fullName: ["name", "full name", "patient", "patient name", "ስም", "ሙሉ ስም", "የታካሚ ስም", "maqaa", "maqaa guutuu"],
  phone: ["phone", "telephone", "mobile", "tel", "ስልክ", "ስልክ ቁጥር", "bilbila", "lakkoofsa bilbilaa"],
  sex: ["sex", "gender", "ጾታ", "saala", "koorniyaa"],
  age: ["age", "እድሜ", "ዕድሜ", "umurii"],
  address: ["address", "kebele", "አድራሻ", "ቀበሌ", "teessoo", "ganda"],
  oldCard: ["card", "card no", "card number", "old card", "mrn", "ካርድ", "የካርድ ቁጥር", "kaardii", "lakk kaardii"],
};
const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[._#:]/g, " ").replace(/\s+/g, " ").trim();

export function findColumns(header: string[]): ImportPlan["columns"] {
  const h = header.map(norm);
  const pick = (names: string[]) => h.findIndex((c) => names.includes(c));
  return {
    fullName: pick(HEADERS.fullName),
    phone: pick(HEADERS.phone),
    sex: pick(HEADERS.sex),
    age: pick(HEADERS.age),
    address: pick(HEADERS.address),
    oldCard: pick(HEADERS.oldCard),
  };
}

/** 09.., 9.. or +2519.. → the form the app stores (0 + 9 digits, or +251 + 9 digits as typed). */
export function cleanPhone(raw: string): string | null | false {
  const v = raw.replace(/[\s\-()]/g, "");
  if (v === "") return null;
  if (/^(\+251|0)[1-9]\d{8}$/.test(v)) return v;
  if (/^251[1-9]\d{8}$/.test(v)) return `+${v}`;
  if (/^[1-9]\d{8}$/.test(v)) return `0${v}`; // Excel drops the leading zero
  return false;
}

function cleanSex(raw: string): "female" | "male" | null | false {
  const v = norm(raw);
  if (v === "") return null;
  if (["f", "female", "woman", "ሴ", "ሴት", "dh", "dhalaa", "dubartii", "du"].includes(v)) return "female";
  if (["m", "male", "man", "ወ", "ወንድ", "dhiira", "dhi"].includes(v)) return "male";
  return false;
}

export function planImport(text: string, existing: { fullName: string; phone: string | null }[]): ImportPlan {
  const all = parseCsv(text.slice(0, MAX_IMPORT_CHARS));
  const columns = findColumns(all[0] ?? []);
  const body = all.slice(1);
  const tooMany = body.length > MAX_IMPORT_ROWS;
  const key = (name: string, phone: string | null) => `${norm(name)}|${phone ? phone.slice(-9) : ""}`;
  const known = new Set(existing.map((p) => key(p.fullName, p.phone)));
  const seen = new Set<string>();
  const rows: ImportRow[] = [];
  const problems: ImportPlan["problems"] = [];
  body.slice(0, MAX_IMPORT_ROWS).forEach((cells, i) => {
    const line = i + 2;
    const cell = (c: number) => (c >= 0 ? (cells[c] ?? "").trim() : "");
    const fullName = cell(columns.fullName).replace(/\s+/g, " ");
    if (fullName.length < 2 || fullName.length > 120) return void problems.push({ line, problem: "name" });
    const phone = cleanPhone(cell(columns.phone));
    if (phone === false) return void problems.push({ line, problem: "phone" });
    const sex = cleanSex(cell(columns.sex));
    if (sex === false) return void problems.push({ line, problem: "sex" });
    const ageText = cell(columns.age);
    const age = ageText === "" ? null : Number(ageText);
    if (age !== null && !(Number.isInteger(age) && age >= 0 && age <= 120)) return void problems.push({ line, problem: "age" });
    const k = key(fullName, phone);
    if (seen.has(k)) return void problems.push({ line, problem: "duplicateInFile" });
    if (known.has(k)) return void problems.push({ line, problem: "alreadyAPatient" });
    seen.add(k);
    const address = cell(columns.address).slice(0, 200) || null;
    rows.push({ line, fullName, phone, sex, age, address, oldCard: cell(columns.oldCard).slice(0, 30) || null });
  });
  return { rows, problems, tooMany, columns };
}
