import { describe, expect, it } from "vitest";
import { appointmentMessages, checkText, MESSAGE_LANGS, missedMessages, owedMessages, paidText } from "./clinic-messages";

const row = { id: "b1", day: "2026-12-24", clock: "08:30", cardNo: 1002, fullName: "Dawit Haile", phone: "0911200002" };
const owing = { patientId: "p1", cardNo: 1002, fullName: "Dawit Haile", phone: null, balance: 1250.5 };

describe("messages to patients", () => {
  it("says the clinic, the card, the day and the time", () => {
    expect(appointmentMessages("Selam Clinic", "en", [row])[0].text).toBe("Selam Clinic: your appointment is on Tahsas 15, 2019 at 08:30. Card no. 1002. If you cannot come, please tell us.");
    expect(missedMessages("Selam Clinic", "en", [row])[0].text).toBe("Selam Clinic: you did not come to your appointment on Tahsas 15, 2019. Card no. 1002. Call us or come by for a new one.");
    expect(owedMessages("Selam Clinic", "en", "2026-12-23", [owing, { ...owing, balance: 0 }]).map((m) => m.text)).toEqual(["Selam Clinic: still to pay 1,250.50 birr. Card no. 1002. If you have paid, sorry, and thank you."]);
    expect(paidText("Selam Clinic", "en", "2026-12-23", { cardNo: 1002, paid: 300, left: 50 })).toBe("Selam Clinic: we received 300.00 birr on Tahsas 14, 2019. Card no. 1002. Still to pay: 50.00 birr. Thank you.");
  });

  it("never carries the patient's name: the phone may be shared", () => {
    for (const lang of MESSAGE_LANGS) {
      const texts = [...appointmentMessages("Selam", lang, [row]), ...missedMessages("Selam", lang, [row]), ...owedMessages("Selam", lang, "2026-12-23", [owing])].map((m) => m.text);
      for (const text of [...texts, checkText("Selam", lang, 1002), paidText("Selam", lang, row.day, { cardNo: 1002, paid: 1, left: 0 })]) {
        expect(text).not.toMatch(/Dawit|Haile/);
        expect(text).toContain("1002");
      }
    }
  });

  it("asks to come again without a word about the illness", () => {
    expect(checkText("Selam Clinic", "en", 1002)).toBe("Selam Clinic: it has been a while since your last visit. Card no. 1002. Call us or come by for an appointment.");
  });

  it("a moved appointment starts unsent", () => {
    const [a] = appointmentMessages("S", "am", [row]);
    expect(appointmentMessages("S", "en", [row])[0].key).toBe(a.key);
    expect(appointmentMessages("S", "am", [{ ...row, clock: "09:00" }])[0].key).not.toBe(a.key);
  });
});
