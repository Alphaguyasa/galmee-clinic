import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { closeErrorKey, toRpcArgs } from "./offline";

describe("toRpcArgs", () => {
  it("moves the kit's client_ref into close-and-bill's close_ref", () => {
    expect(toRpcArgs("cl_close_visit_and_bill", { p_visit: "v", p_paid: 10, p_client_ref: "r" })).toEqual({
      p_visit: "v",
      p_paid: 10,
      p_close_ref: "r",
    });
  });
  it("leaves other calls alone", () => {
    expect(toRpcArgs("other", { p_client_ref: "r" })).toEqual({ p_client_ref: "r" });
  });
});

describe("closeErrorKey", () => {
  it("maps the database refusals", () => {
    expect(closeErrorKey("visit_closed")).toBe("error_visit_closed");
    expect(closeErrorKey("x lab_pending y")).toBe("error_lab_pending");
    expect(closeErrorKey("overpayment")).toBe("error_overpayment");
    expect(closeErrorKey("balance_due")).toBe("error_balance_due");
    expect(closeErrorKey("boom")).toBe("error_other");
  });
});
