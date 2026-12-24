import { plainNumber } from "@/lib/galmee/typed-number";
import { z } from "zod";

export const MIN_PASSWORD = 10;

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().max(128),
});

export const signupSchema = credentialsSchema.extend({
  password: z.string().min(MIN_PASSWORD).max(128),
});

// Ethiopian mobile/landline: 09xxxxxxxx, 07xxxxxxxx or +2519xxxxxxxx; spaces and dashes allowed.
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+251|0)[1-9]\d{8}$/));

export const onboardingSchema = z.object({
  clinicName: z.string().trim().min(2).max(120),
  fullName: z.string().trim().min(2).max(120),
  phone: phoneSchema,
});

export function formToObject(formData: FormData, keys: readonly string[]) {
  return Object.fromEntries(keys.map((k) => [k, formData.get(k) ?? ""]));
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? undefined : v));

export const patientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.union([z.literal("").transform(() => undefined), phoneSchema]),
  sex: z.enum(["female", "male", ""]).transform((v) => (v === "" ? undefined : v)),
  age: z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : Number(v)))
    .pipe(z.number().int().min(0).max(120).optional()),
  address: optionalText(200),
  clientRef: z.string().uuid(),
});
export type PatientInput = z.output<typeof patientSchema>;

export const patientEditSchema = patientSchema.extend({ patientId: z.string().uuid() });
export type PatientEditInput = z.output<typeof patientEditSchema>;

/** Search text for patients: letters (any script), digits, spaces and + only, at most 60 characters. */
export function cleanPatientQuery(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s+]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

export const SERVICE_KINDS = ["consultation", "lab", "procedure", "other"] as const;

export const serviceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(SERVICE_KINDS),
  price: z
    .string()
    .trim()
    .transform(plainNumber)
    .pipe(z.string().regex(/^\d{1,9}(\.\d{1,2})?$/))
    .transform(Number),
});
export const serviceEditSchema = serviceSchema.extend({ id: z.string().uuid() });
export type ServiceInput = z.output<typeof serviceSchema>;

const birrAmount = z
  .string()
  .trim()
  .transform(plainNumber)
  .pipe(z.string().regex(/^\d{1,9}(\.\d{1,2})?$/))
  .transform(Number);

export const PAY_METHODS = ["cash", "telebirr"] as const;

/** Close-and-bill form. A Telebirr payment needs its transaction number; a due date only matters when part is left on credit. */
export const closeVisitSchema = z
  .object({
    visitId: z.string().uuid(),
    paid: birrAmount,
    method: z.enum(PAY_METHODS),
    reference: optionalText(60),
    due: z.union([z.literal("").transform(() => undefined), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
    closeRef: z.string().uuid(),
  })
  .refine((v) => v.method !== "telebirr" || v.paid === 0 || Boolean(v.reference), { path: ["reference"] });
export type CloseVisitInput = z.output<typeof closeVisitSchema>;

/** A patient paying off (part of) what they owe. Telebirr needs its transaction number. */
export const repaymentSchema = z
  .object({
    patientId: z.string().uuid(),
    amount: birrAmount.refine((v) => v > 0),
    method: z.enum(PAY_METHODS),
    reference: optionalText(60),
    clientRef: z.string().uuid(),
  })
  .refine((v) => v.method !== "telebirr" || Boolean(v.reference), { path: ["reference"] });
export type RepaymentInput = z.output<typeof repaymentSchema>;

export const labRequestSchema = z.object({
  visitId: z.string().uuid(),
  serviceId: z.string().uuid(),
  note: optionalText(500),
  clientRef: z.string().uuid(),
});

export const LAB_FLAGS = ["normal", "low", "high", "abnormal"] as const;

const labResultRow = z.object({
  analyte: z.string().trim().min(1).max(120),
  value: z.string().trim().min(1).max(200),
  unit: z.string().trim().max(40),
  reference_range: z.string().trim().max(80),
  flag: z.union([z.literal(""), z.enum(LAB_FLAGS)]),
});

/** Lab results for one order: 1 to 30 lines, each analyte once (the database has the same rule). */
export const labResultsSchema = z.object({
  orderId: z.string().uuid(),
  results: z
    .array(labResultRow)
    .min(1)
    .max(30)
    .refine((rows) => new Set(rows.map((r) => r.analyte.toLowerCase())).size === rows.length, { message: "duplicate" }),
});

export const appointmentSchema = z.object({
  patientId: z.string().uuid(),
  doctorId: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  minutes: z.coerce.number().int().refine((m) => [15, 30, 45, 60].includes(m)),
  note: optionalText(200),
});

export const appointmentStatusSchema = z.object({
  bookingId: z.string().uuid(),
  status: z.enum(["checked_in", "cancelled", "no_show"]),
});

const noteText = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(max))
    .transform((v) => (v === "" ? null : v));

/** The doctor's notes on one visit; limits match the `cl_visit_notes` checks. */
export const visitNotesSchema = z.object({
  seen: z.iso.datetime({ offset: true }).nullable(),
  visitId: z.string().uuid(),
  complaint: noteText(2000),
  findings: noteText(4000),
  diagnosis: noteText(2000),
  treatment: noteText(4000),
});
