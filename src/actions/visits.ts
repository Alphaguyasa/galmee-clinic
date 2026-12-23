"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/server/dal/session";
import { MOVABLE_STATUSES } from "@/lib/visit-status";
import { closeVisitSchema, phoneSchema } from "@/server/validation";
import {
  addVisitService,
  callNextPatient,
  closeVisitAndBill,
  type CloseResult,
  openVisit,
  requeueVisit,
  reverseVisitService,
  sendQueueTicket,
  setVisitDoctor,
  setVisitStatus,
  type LineResult,
  type QueueResult,
  type OpenVisitResult,
  type SetStatusResult,
} from "@/server/dal/visits";

const openVisitSchema = z.object({ patientId: z.string().uuid(), clientRef: z.string().uuid() });

export async function addToQueue(input: unknown): Promise<OpenVisitResult> {
  const parsed = openVisitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "generic" };
  // Server Actions are public endpoints: re-check the session here, not only on the page.
  await getSession();
  const result = await openVisit(parsed.data);
  if (result.ok || result.code === "alreadyOpen") {
    revalidatePath("/");
    revalidatePath("/patients");
  }
  return result;
}

const statusSchema = z.object({ visitId: z.string().uuid(), status: z.enum(MOVABLE_STATUSES) });

export async function moveVisit(input: unknown): Promise<SetStatusResult> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "generic" };
  await getSession();
  const result = await setVisitStatus(parsed.data);
  if (result.ok) {
    revalidatePath("/");
    revalidatePath(`/visits/${parsed.data.visitId}`);
  }
  return result;
}

export async function callNext(serving: unknown): Promise<QueueResult> {
  const parsed = z.number().int().min(0).safeParse(serving);
  if (!parsed.success) return { ok: false, code: "generic" };
  await getSession();
  const result = await callNextPatient(parsed.data);
  revalidatePath("/");
  return result;
}

export async function requeue(visitId: unknown): Promise<QueueResult> {
  const parsed = z.string().uuid().safeParse(visitId);
  if (!parsed.success) return { ok: false, code: "generic" };
  await getSession();
  const result = await requeueVisit(parsed.data);
  revalidatePath("/");
  revalidatePath(`/visits/${parsed.data}`);
  return result;
}

const ticketSchema = z.object({ visitId: z.string().uuid(), phone: phoneSchema });

export async function sendTicket(input: unknown): Promise<QueueResult> {
  const parsed = ticketSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: parsed.error.issues[0]?.path[0] === "phone" ? "badPhone" : "generic" };
  await getSession();
  const result = await sendQueueTicket(parsed.data);
  if (result.ok || result.code === "ticketSent") {
    revalidatePath("/");
    revalidatePath(`/visits/${parsed.data.visitId}`);
  }
  return result;
}

const addLineSchema = z.object({ visitId: z.string().uuid(), serviceId: z.string().uuid(), clientRef: z.string().uuid() });

export async function addLine(input: unknown): Promise<LineResult> {
  const parsed = addLineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "generic" };
  await getSession();
  const result = await addVisitService(parsed.data);
  if (result.ok) revalidatePath(`/visits/${parsed.data.visitId}`);
  return result;
}

const reverseSchema = z.object({ visitId: z.string().uuid(), lineId: z.string().uuid() });

export async function removeLine(input: unknown): Promise<LineResult> {
  const parsed = reverseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "generic" };
  await getSession();
  const result = await reverseVisitService(parsed.data.lineId);
  if (result.ok) revalidatePath(`/visits/${parsed.data.visitId}`);
  return result;
}

export type CloseActionResult = CloseResult | { ok: false; code: "reference" | "amount" };

export async function closeAndBill(input: unknown): Promise<CloseActionResult> {
  const parsed = closeVisitSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { ok: false, code: field === "reference" ? "reference" : field === "paid" ? "amount" : "generic" };
  }
  await getSession();
  const result = await closeVisitAndBill(parsed.data);
  if (result.ok || result.code === "closed") {
    revalidatePath("/");
    revalidatePath(`/visits/${parsed.data.visitId}`);
  }
  return result;
}

const doctorSchema = z.object({ visitId: z.string().uuid(), doctorId: z.union([z.literal(""), z.string().uuid()]).transform((v) => v || null) });

/** Whose visit it is. The database decides who may choose, and that the person chosen is a doctor here. */
export async function chooseVisitDoctor(input: unknown): Promise<SetStatusResult> {
  const parsed = doctorSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "generic" };
  await getSession();
  const result = await setVisitDoctor(parsed.data);
  if (result.ok) revalidatePath(`/visits/${parsed.data.visitId}`);
  return result;
}
