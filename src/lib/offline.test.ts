import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import type { QueueEntry } from "@/lib/galmee/offline-queue";
import { closeErrorKey, toRpcArgs, waitingBillFor, waitingRepaid, waitingVisitIds } from "./offline";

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

describe("waitingBillFor", () => {
  const entry = (seq: number, visit: string, state: QueueEntry["state"] = "pending", rpc = "cl_close_visit_and_bill"): QueueEntry => ({
    seq,
    client_ref: `r${seq}`,
    rpc,
    args: { p_visit: visit, p_paid: 100, p_client_ref: `r${seq}` },
    state,
    attempts: 0,
    created_at: seq,
  });

  it("finds the bill still waiting for this visit", () => {
    expect(waitingBillFor([entry(1, "a"), entry(2, "b")], "b")?.client_ref).toBe("r2");
  });
  it("ignores refused bills, other visits and other calls", () => {
    expect(waitingBillFor([entry(1, "b", "dead"), entry(2, "a"), entry(3, "b", "pending", "other")], "b")).toBeUndefined();
    expect(waitingBillFor([], "b")).toBeUndefined();
  });
});

describe("waitingVisitIds", () => {
  it("lists the visits with a bill still waiting, once each", () => {
    const e = (seq: number, visit: unknown, state: QueueEntry["state"] = "pending"): QueueEntry => ({
      seq,
      client_ref: `r${seq}`,
      rpc: "cl_close_visit_and_bill",
      args: { p_visit: visit },
      state,
      attempts: 0,
      created_at: seq,
    });
    expect([...waitingVisitIds([e(1, "a"), e(2, "a"), e(3, "b", "dead"), e(4, 7), e(5, "c")])]).toEqual(["a", "c"]);
  });
});

describe("waitingRepaid", () => {
  const paid = (customer: string, amount: number, state: QueueEntry["state"] = "pending"): QueueEntry => ({
    seq: 1, client_ref: "r", rpc: "record_repayment", args: { p_customer: customer, p_amount: amount }, state, attempts: 0, created_at: 1,
  });
  it("adds what this patient paid back that was not sent yet", () => {
    expect(waitingRepaid([paid("c1", 100.1), paid("c1", 50.2), paid("c2", 900), paid("c1", 70, "dead")], "c1")).toBe(150.3);
    expect(waitingRepaid([], "c1")).toBe(0);
  });
});
