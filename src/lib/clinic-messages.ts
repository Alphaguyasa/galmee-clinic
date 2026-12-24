/**
 * Messages to patients from the clinic's own phone. A phone is often shared at home, so a text carries the clinic, the
 * card number, the day and the time (or the sum), never a name, a doctor, a service or a reason.
 */
import { shareAmount } from "@/lib/galmee/balance-share";
import { formatEthDay, type EthLang } from "@/lib/galmee/eth-calendar";
import { saidTime, type PhoneMessage } from "@/lib/galmee/phone-messages";

export const MESSAGE_LANGS = ["am", "om", "en"] as const;

type Booked = { id: string; day: string; clock: string; cardNo: number; fullName: string; phone: string | null };
type Words = {
  card: (n: number) => string;
  coming: (clinic: string, day: string, time: string) => string;
  change: string;
  missed: (clinic: string, day: string) => string;
  again: string;
  /** Says nothing of the illness: somebody else may read it. */
  check: (clinic: string) => string;
  owed: (clinic: string, amount: string) => string;
  paid: string;
  received: (clinic: string, amount: string, day: string) => string;
  left: (amount: string) => string;
  thanks: string;
};

const WORDS: Record<EthLang, Words> = {
  am: {
    card: (n) => `የካርድ ቁ. ${n}።`,
    coming: (c, d, t) => `${c}፦ ቀጠሮዎ ${d}፣ ${t}።`,
    change: "መምጣት ካልቻሉ እባክዎ ያሳውቁን።",
    missed: (c, d) => `${c}፦ በ${d} ቀጠሮዎ አልመጡም።`,
    again: "አዲስ ቀጠሮ ለመያዝ ይደውሉልን ወይም ይምጡ።",
    check: (c) => `${c}፦ ከመጨረሻው ጉብኝትዎ ጊዜ አልፏል።`,
    owed: (c, a) => `${c}፦ ያልተከፈለ ቀሪ ${a} ብር።`,
    paid: "ከፍለው ከሆነ ይቅርታ፤ እናመሰግናለን።",
    received: (c, a, d) => `${c}፦ ${a} ብር ተቀብለናል፣ ${d}።`,
    left: (a) => `ቀሪ ${a} ብር።`,
    thanks: "እናመሰግናለን።",
  },
  om: {
    card: (n) => `Lakk. kaardii ${n}.`,
    coming: (c, d, t) => `${c}: beellamni keessan ${d}, ${t}.`,
    change: "Dhufuu yoo hin dandeenye maaloo nu beeksisaa.",
    missed: (c, d) => `${c}: beellama keessan ${d} hin dhufne.`,
    again: "Beellama haaraa qabachuuf nuuf bilbilaa ykn kottaa.",
    check: (c) => `${c}: erga dhuftanii yeroon darbeera.`,
    owed: (c, a) => `${c}: kan hin kaffalamne birrii ${a}.`,
    paid: "Yoo kaffaltanii jiraattan dhiifama; galatoomaa.",
    received: (c, a, d) => `${c}: birrii ${a} fudhanneerra, ${d}.`,
    left: (a) => `Kan hafe birrii ${a}.`,
    thanks: "Galatoomaa.",
  },
  en: {
    card: (n) => `Card no. ${n}.`,
    coming: (c, d, t) => `${c}: your appointment is on ${d} at ${t}.`,
    change: "If you cannot come, please tell us.",
    missed: (c, d) => `${c}: you did not come to your appointment on ${d}.`,
    again: "Call us or come by for a new one.",
    check: (c) => `${c}: it has been a while since your last visit.`,
    owed: (c, a) => `${c}: still to pay ${a} birr.`,
    paid: "If you have paid, sorry, and thank you.",
    received: (c, a, d) => `${c}: we received ${a} birr on ${d}.`,
    left: (a) => `Still to pay: ${a} birr.`,
    thanks: "Thank you.",
  },
};

const short = (clinic: string) => (clinic.trim().length > 60 ? `${clinic.trim().slice(0, 59)}…` : clinic.trim());

/** Appointments of a day still ahead; another time is another message. */
export function appointmentMessages(clinic: string, lang: EthLang, rows: readonly Booked[]): PhoneMessage[] {
  const w = WORDS[lang];
  return rows.map((r) => ({
    key: `appointment:${r.id}:${r.day}:${r.clock}`,
    name: r.fullName,
    detail: `${r.clock} · #${r.cardNo}`,
    phone: r.phone,
    text: [w.coming(short(clinic), formatEthDay(r.day, lang, false), saidTime(r.clock, lang)), w.card(r.cardNo), w.change].join(" "),
  }));
}

export function missedMessages(clinic: string, lang: EthLang, rows: readonly Booked[]): PhoneMessage[] {
  const w = WORDS[lang];
  return rows.map((r) => ({
    key: `missed:${r.id}`,
    name: r.fullName,
    detail: `${formatEthDay(r.day, lang, false)} · #${r.cardNo}`,
    phone: r.phone,
    text: [w.missed(short(clinic), formatEthDay(r.day, lang, false)), w.card(r.cardNo), w.again].join(" "),
  }));
}

export type Owing = { patientId: string; cardNo: number; fullName: string; phone: string | null; balance: number };

/** What is still to pay. Another sum or another month is another message. */
export function owedMessages(clinic: string, lang: EthLang, today: string, rows: readonly Owing[]): PhoneMessage[] {
  const w = WORDS[lang];
  return rows
    .filter((r) => r.balance > 0)
    .map((r) => ({
      key: `owed:${r.patientId}:${r.balance}:${today.slice(0, 7)}`,
      name: r.fullName,
      detail: `${shareAmount(r.balance)} · #${r.cardNo}`,
      phone: r.phone,
      text: [w.owed(short(clinic), shareAmount(r.balance)), w.card(r.cardNo), w.paid].join(" "),
    }));
}

/** To a patient the doctor would like to see again. */
export function checkText(clinic: string, lang: EthLang, cardNo: number): string {
  const w = WORDS[lang];
  return [w.check(short(clinic)), w.card(cardNo), lang === "en" ? "Call us or come by for an appointment." : w.again].join(" ");
}

/** A paid bill as text: the sum and the day, not what it was for. */
export function paidText(clinic: string, lang: EthLang, day: string, input: { cardNo: number; paid: number; left: number }): string {
  const w = WORDS[lang];
  return [w.received(short(clinic), shareAmount(input.paid), formatEthDay(day, lang, false)), w.card(input.cardNo), input.left > 0 ? w.left(shareAmount(input.left)) : null, w.thanks].filter(Boolean).join(" ");
}
