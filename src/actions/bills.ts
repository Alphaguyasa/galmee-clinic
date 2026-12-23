"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cleanReason, type VoidResult } from "@/lib/galmee/repayment-void";
import { reopenBill, type ReopenResult } from "@/server/dal/bill-voids";
import { voidRepayment } from "@/server/dal/repayment-voids";
import { getSession } from "@/server/dal/session";

const reopenSchema = z.object({ visitId: z.uuid(), reason: z.string().trim().min(3).max(200) });

/** Opens a closed visit again to correct its bill. Owner and managers; the database checks the same. */
export async function correctBill(input: unknown): Promise<ReopenResult> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return { ok: false, code: "notAllowed" };
  const parsed = reopenSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: parsed.error.issues[0]?.path[0] === "reason" ? "reason" : "generic" };
  const result = await reopenBill(parsed.data.visitId, parsed.data.reason);
  if (result.ok || result.code === "notClosed") revalidatePath("/", "layout");
  return result;
}

/** Takes back a repayment written down by mistake. Owner and managers; the database checks the same. */
export async function takeRepaymentBack(paymentId: string, reason: string): Promise<VoidResult> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return { ok: false, problem: "notAllowed" };
  const id = z.uuid().safeParse(paymentId);
  const why = cleanReason(reason);
  if (!id.success) return { ok: false, problem: "notFound" };
  if (!why) return { ok: false, problem: "reason" };
  const result = await voidRepayment(id.data, why);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
