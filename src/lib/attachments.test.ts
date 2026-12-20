import { describe, expect, it } from "vitest";
import { ATTACHMENT_MAX_BYTES, attachmentErrorCode, attachmentPath, checkAttachment, formatBytes, pathBelongs } from "./attachments";

const T = "11111111-1111-4111-8111-111111111111";
const P = "22222222-2222-4222-8222-222222222222";
const F = "33333333-3333-4333-8333-333333333333";

describe("attachments", () => {
  it("accepts photos and PDFs up to 5 MB with a title", () => {
    expect(checkAttachment({ type: "application/pdf", size: 1000 }, "CBC")).toBeNull();
    expect(checkAttachment({ type: "image/jpeg", size: ATTACHMENT_MAX_BYTES }, "X-ray")).toBeNull();
    expect(checkAttachment({ type: "application/msword", size: 1000 }, "x")).toBe("type");
    expect(checkAttachment({ type: "image/png", size: ATTACHMENT_MAX_BYTES + 1 }, "x")).toBe("size");
    expect(checkAttachment({ type: "image/png", size: 10 }, "  ")).toBe("title");
  });

  it("builds and checks the storage path", () => {
    const path = attachmentPath(T, P, F, "application/pdf");
    expect(path).toBe(`${T}/${P}/${F}.pdf`);
    expect(pathBelongs(path!, T, P)).toBe(true);
    expect(pathBelongs(path!, T, F)).toBe(false);
    expect(pathBelongs(`${T}/${P}/../x.pdf`, T, P)).toBe(false);
    expect(attachmentPath(T, P, "nope", "application/pdf")).toBeNull();
    expect(attachmentPath(T, P, F, "text/html")).toBeNull();
  });

  it("maps server refusals", () => {
    expect(attachmentErrorCode("not_permitted")).toBe("not_permitted");
    expect(attachmentErrorCode("file_missing")).toBe("missing");
    expect(attachmentErrorCode("patient_not_found")).toBe("not_found");
    expect(attachmentErrorCode("column cl_attachments.kind does not exist", "42703")).toBe("unavailable");
    expect(attachmentErrorCode("x")).toBe("generic");
  });

  it("formats sizes", () => {
    expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
    expect(formatBytes(20 * 1024)).toBe("20 KB");
  });
});
