import { describe, expect, it } from "vitest";
import { cleanPhone, findColumns, MAX_IMPORT_ROWS, planImport } from "./patient-import";

describe("patient import", () => {
  it("finds columns in English, Amharic or Afaan Oromo headers", () => {
    expect(findColumns(["Card No.", "Full name", "Phone", "Sex", "Age", "Kebele"])).toEqual({ fullName: 1, phone: 2, sex: 3, age: 4, address: 5, oldCard: 0 });
    expect(findColumns(["ሙሉ ስም", "ስልክ", "ጾታ", "ካርድ"])).toMatchObject({ fullName: 0, phone: 1, sex: 2, oldCard: 3, age: -1 });
    expect(findColumns(["Maqaa", "Bilbila", "Saala"])).toMatchObject({ fullName: 0, phone: 1, sex: 2 });
  });

  it("puts back the leading zero Excel drops and refuses odd phones", () => {
    expect(cleanPhone("911223344")).toBe("0911223344");
    expect(cleanPhone("+251 911 22 33 44")).toBe("+251911223344");
    expect(cleanPhone("251911223344")).toBe("+251911223344");
    expect(cleanPhone("")).toBeNull();
    expect(cleanPhone("12345")).toBe(false);
  });

  it("checks every row and says why a row is left out", () => {
    const csv = [
      "card,name,phone,sex,age,address",
      "A-12,Almaz Kebede,911223344,F,34,Kebele 03",
      "A-13,X,0911000000,F,,",
      "A-14,Bekele Tadesse,12345,M,,",
      "A-15,Chaltu Abdi,,ሴ,200,",
      "A-16,Almaz Kebede,0911223344,F,34,",
      "A-17,Dawit Alemu,0922000000,M,,",
      '"A-18","Eden, Girma",0933000000,maybe,,',
    ].join("\n");
    const plan = planImport(csv, [{ fullName: "dawit alemu", phone: "+251922000000" }]);
    expect(plan.rows).toEqual([{ line: 2, fullName: "Almaz Kebede", phone: "0911223344", sex: "female", age: 34, address: "Kebele 03", oldCard: "A-12" }]);
    expect(plan.problems).toEqual([
      { line: 3, problem: "name" }, { line: 4, problem: "phone" }, { line: 5, problem: "age" },
      { line: 6, problem: "duplicateInFile" }, { line: 7, problem: "alreadyAPatient" }, { line: 8, problem: "sex" },
    ]);
  });

  it("takes at most one batch and says so", () => {
    const csv = ["name", ...Array.from({ length: MAX_IMPORT_ROWS + 3 }, (_, i) => `Patient ${i}`)].join("\r\n");
    const plan = planImport(csv, []);
    expect(plan.tooMany).toBe(true);
    expect(plan.rows).toHaveLength(MAX_IMPORT_ROWS);
  });
});
