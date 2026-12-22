import { shiftDay } from "@/lib/galmee/eth-calendar";

/** What a medical certificate says: the patient needs rest, was only seen at the clinic, or is fit again. */
export const CERTIFICATE_KINDS = ["rest", "attended", "fit"] as const;
export type CertificateKind = (typeof CERTIFICATE_KINDS)[number];

/** Longer sick leave is for a hospital board to decide, not one visit's certificate. */
export const REST_MAX_DAYS = 60;

/** The days typed by the doctor as a whole number in range, or null. */
export function restDays(text: string): number | null {
  const s = text.trim();
  if (!/^\d{1,3}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= REST_MAX_DAYS ? n : null;
}

/** The last day of rest when it starts on `from`: one day of rest ends the day it starts. */
export function restUntil(from: string, days: number): string {
  return shiftDay(from, days - 1);
}
