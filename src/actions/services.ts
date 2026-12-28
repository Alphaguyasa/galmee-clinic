"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createService, setServiceActive, updateService, type ServiceWriteResult } from "@/server/dal/services";
import { getSession } from "@/server/dal/session";
import { formToObject, serviceEditSchema, serviceSchema } from "@/server/validation";
import { getTranslations } from "next-intl/server";
import type { TapAnswer } from "@/components/galmee/tap-form";

export type ServiceFormState =
  | { ok?: boolean; error?: "errorName" | "errorPrice" | "errorDuplicate" | "errorNotAllowed" | "errorGeneric" }
  | undefined;

function saved(result: ServiceWriteResult): ServiceFormState {
  if (!result.ok) {
    return { error: result.code === "duplicate" ? "errorDuplicate" : result.code === "notAllowed" ? "errorNotAllowed" : "errorGeneric" };
  }
  revalidatePath("/services");
  return { ok: true };
}

function fieldError(field: PropertyKey | undefined): ServiceFormState {
  return { error: field === "price" ? "errorPrice" : field === "name" ? "errorName" : "errorGeneric" };
}

export async function addService(_prev: ServiceFormState, formData: FormData): Promise<ServiceFormState> {
  const parsed = serviceSchema.safeParse(formToObject(formData, ["name", "kind", "price"]));
  if (!parsed.success) return fieldError(parsed.error.issues[0]?.path[0]);
  await getSession();
  return saved(await createService(parsed.data));
}

export async function editService(_prev: ServiceFormState, formData: FormData): Promise<ServiceFormState> {
  const parsed = serviceEditSchema.safeParse(formToObject(formData, ["id", "name", "kind", "price"]));
  if (!parsed.success) return fieldError(parsed.error.issues[0]?.path[0]);
  await getSession();
  const { id, ...input } = parsed.data;
  return saved(await updateService(id, input));
}

const toggleSchema = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) });

export async function toggleService(formData: FormData): Promise<TapAnswer> {
  const parsed = toggleSchema.safeParse(formToObject(formData, ["id", "active"]));
  if (!parsed.success) return;
  await getSession();
  const result = await setServiceActive(parsed.data.id, parsed.data.active === "true");
  revalidatePath("/services");
  return result.ok ? undefined : { error: (await getTranslations("services"))(result.code === "notAllowed" ? "errorNotAllowed" : "errorGeneric") };
}
