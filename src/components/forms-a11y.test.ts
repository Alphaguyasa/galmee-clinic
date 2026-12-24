// @vitest-environment jsdom
/**
 * Accessibility check for the clinic forms: each form is rendered the way
 * its page renders it, in all three languages, and run through axe-core's
 * WCAG 2.1 A/AA rules (labels, names, ids, roles). Colour contrast is checked
 * on the tokens by src/lib/galmee/contrast.test.ts.
 */
import { createElement, type FC, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import am from "../../messages/am.json";
import en from "../../messages/en.json";
import om from "../../messages/om.json";
import { axeViolations } from "@/lib/galmee/a11y-check";
import { BookAppointment } from "./book-appointment";
import { CloseVisit } from "./close-visit";
import { LabResultsForm } from "./lab-results-form";
import { PatientForm } from "./patient-form";
import { PayBalance } from "./pay-balance";
import { QueueTicket } from "./queue-ticket";
import { ServiceForm } from "./service-form";
import { VisitNotesForm } from "./visit-notes-form";

// Forms post to server actions and use the app router; the check only renders them.
vi.mock("@/actions/patients", () => ({ addPatient: async () => undefined, editPatient: async () => undefined }));
vi.mock("@/actions/services", () => ({ addService: async () => undefined, editService: async () => undefined }));
vi.mock("@/actions/repayments", () => ({ payBalance: async () => undefined }));
vi.mock("@/actions/labs", () => ({ requestLabTest: async () => undefined, saveLabResults: async () => undefined }));
vi.mock("@/actions/appointments", () => ({ book: async () => undefined }));
vi.mock("@/actions/visit-notes", () => ({ saveNotes: async () => undefined }));
vi.mock("@/actions/visits", () => ({ closeAndBill: async () => undefined, requeue: async () => undefined, sendTicket: async () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {}, replace() {} }), usePathname: () => "/" }));

const MESSAGES = { en, am, om } as const;
const LANGS = ["en", "am", "om"] as const;
const Intl = NextIntlClientProvider as unknown as FC<{ locale: string; messages: object; timeZone: string; children?: ReactNode }>;

const cases: [string, () => ReactElement][] = [
  ["PatientForm", () => createElement(PatientForm)],
  ["PatientForm (edit)", () => createElement(PatientForm, { patient: { id: "p1", fullName: "Chaltu Abebe", phone: "", sex: "female", age: "36", address: "" } })],
  ["QueueTicket", () => createElement(QueueTicket, { visitId: "v1", patientName: "Chaltu Abebe", phone: null, sentAt: null, waiting: true })],
  ["ServiceForm (edit)", () => createElement(ServiceForm, { service: { id: "s1", name: "CBC", kind: "lab", price: 250 } })],
  ["PayBalance", () => createElement(PayBalance, { patientId: "p1", customerId: "c1", owed: 45000 })],
  ["LabResultsForm", () => createElement(LabResultsForm, { orderId: "o1", testName: "CBC" })],
  ["BookAppointment", () => createElement(BookAppointment, { patientId: "p1", doctors: [{ userId: "d1", fullName: "Dr. Meron" }], today: "2026-12-21" })],
  ["VisitNotesForm", () => createElement(VisitNotesForm, { visitId: "v1", initial: { complaint: "Cough", findings: "", diagnosis: "", treatment: "" }, savedLabel: null, savedAt: null })],
  ["CloseVisit", () => createElement(CloseVisit, { visitId: "v1", total: 35000, canCredit: true, labPending: false })],
];

const render = (el: ReactElement, lang: (typeof LANGS)[number]) =>
  renderToStaticMarkup(createElement(Intl, { locale: lang, messages: MESSAGES[lang], timeZone: "Africa/Addis_Ababa" }, el));

describe("clinic forms pass axe (WCAG 2.1 A/AA, contrast checked on the tokens)", () => {
  for (const [name, el] of cases) {
    it(name, async () => {
      for (const lang of LANGS) {
        const html = render(el(), lang);
        expect(html, `${name} (${lang}) renders a field`).toMatch(/<(input|select|textarea)\b/);
        expect(await axeViolations(html, lang), `${name} (${lang})`).toEqual([]);
      }
    });
  }
});
