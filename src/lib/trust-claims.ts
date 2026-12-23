import type { TrustChecklist } from "@/lib/galmee/trust";

/**
 * Claims checklist for the trust page of this app. A feature is `live` only when it has
 * shipped here and the evidence named next to it passes. Repo paths are checked by
 * `trust-claims.test.ts`; database facts are re-read before a feature is switched on.
 * When a pending feature ships, set it live in the same commit as its test.
 */
export const TRUST_CHECKLIST: TrustChecklist = {
  tenant_isolation: { live: true, evidence: "supabase/tests/core_rls_test.sql supabase/tests/cl_rls_test.sql" },
  // Clinic words: visit notes are hidden from reception and the lab, card openings are logged (cl_rls_test).
  staff_logins: {
    live: true,
    evidence: "src/components/galmee/staff.test.ts supabase/tests/cl_rls_test.sql",
    text: {
      en: "You, and the staff you invite, each with their own login. Reception and the lab cannot read visit notes, and every time someone opens a patient card it is recorded; the owner can see who.",
      am: "እርስዎ እና እርስዎ የጋበዟቸው ሠራተኞች፣ እያንዳንዳቸው በራሳቸው መግቢያ። መቀበያና ላቦራቶሪ የምርመራ ማስታወሻን ማንበብ አይችሉም፤ ማንም የታካሚ ካርድ በከፈተ ቁጥር ይመዘገባል፤ ባለቤቱ ማን እንደከፈተ ማየት ይችላል።",
      om: "Isin, fi hojjettoota isin affeertan, tokkoon tokkoon isaanii seensa mataa isaaniitiin. Simannaa fi laboraatoriin yaadannoo daawwannaa dubbisuu hin danda'an; yeroo namni tokko kaardii dhukkubsataa bane hundatti ni galmaa'a; abbaan qabeenyaa eenyu akka bane arguu danda'a.",
    },
  },
  ledger_no_edit: {
    live: true,
    evidence: "database: no UPDATE policy and no UPDATE grant on payments and the other core ledger tables (since 2026-11-17)",
  },
  // Owners can still delete a payment row (the deletion is written to the audit log). Not claimed until that is closed.
  ledger_no_delete: { live: false, evidence: "" },
  server_copy: { live: true, evidence: "src/lib/offline.test.ts src/lib/galmee/page-cache.test.ts" },
  sign_out_everywhere: { live: false, evidence: "" },
  // Closing a visit and billing it is what waits on the phone here.
  offline_queue: {
    live: true,
    evidence: "src/lib/offline.test.ts src/lib/galmee/offline-queue.test.ts src/lib/galmee/offline-sync.test.ts",
    text: {
      en: "You keep closing visits and taking payment. The bill is saved on the phone and sent when the network is back, only once.",
      am: "ጉብኝቶችን መዝጋትና ክፍያ መቀበል ይቀጥላሉ። ሂሳቡ በስልኩ ላይ ተቀምጦ ኔትወርክ ሲመለስ አንድ ጊዜ ብቻ ይላካል።",
      om: "Daawwannaa cufuu fi kaffaltii fudhachuu itti fuftu. Kaffaltiin bilbila irratti kuufamee yeroo neetworkiin deebi'u al tokko qofa ergama.",
    },
  },
  nightly_backups: { live: false, evidence: "" },
  restore_drills: { live: false, evidence: "" },
  csv_export: { live: true, evidence: "src/lib/clinic-export.test.ts" },
  deletion_on_request: { live: false, evidence: "" },
  message_caps: { live: true, evidence: "notification sender: per-business daily cap, rows over the cap are skipped" },
  no_custody: { live: true, evidence: "the app records cash, Telebirr and bank payments; it has no payment collection code" },
  disclosure: { live: true, evidence: "src/lib/galmee/trust.test.ts src/app/.well-known/security.txt/route.ts" },
  monday_numbers: { live: false, evidence: "" },
};

/** Where security reports go (shown on the trust page and in security.txt). */
export const SECURITY_CONTACT = "alphaguyasa@gmail.com";
