"use client";

import { createOfflineQueue, type OfflineQueue, type QueueEntry } from "@/lib/galmee/offline-queue";
import { createLateReplay } from "@/lib/galmee/late-replay";
import { createSyncEngine, type RpcCall, type SyncEngine } from "@/lib/galmee/offline-sync";
import { createClient } from "@/lib/supabase/client";

/** Money RPCs that may wait on this phone for the network. */
export const QUEUEABLE_RPCS = ["cl_close_visit_and_bill", "record_repayment"] as const;

/**
 * The kit fixes one `p_client_ref` per action before the first try; close-and-bill keeps that
 * idempotency key in `p_close_ref`, so it is renamed on the way out.
 */
export function toRpcArgs(rpc: string, args: Record<string, unknown>): Record<string, unknown> {
  if (rpc !== "cl_close_visit_and_bill") return args;
  const { p_client_ref, ...rest } = args;
  return { ...rest, p_close_ref: p_client_ref };
}

/** Says whether the clinic is read-only (unpaid after the grace days, or closed). Set by the signed-in frame. */
let writeLocked: () => boolean = () => false;
export function setWriteLock(check: (() => boolean) | null): void {
  writeLocked = check ?? (() => false);
}

let instance: { queue: OfflineQueue; engine: SyncEngine } | null = null;

/** One queue and one replay engine per browser tab. */
export function getOffline(): { queue: OfflineQueue; engine: SyncEngine } {
  if (instance) return instance;
  const supabase = createClient();
  const call: RpcCall = async (rpc, args) => {
    // The list above is the only way in; the queue refuses any other name.
    const { data, error, status } = await supabase.rpc(rpc as (typeof QUEUEABLE_RPCS)[number], toRpcArgs(rpc, args) as never);
    return { data, error, status };
  };
  // Money of an earlier day goes with the time it was taken, so it counts on that day.
  const replay = createLateReplay({
    call,
    toArgs: toRpcArgs,
    late: async (args) => {
      const { data, error, status } = await supabase.rpc("replay_entry" as never, args as never);
      return { data, error, status };
    },
  });
  const queue = createOfflineQueue({ dbName: "galmee-clinic-queue", rpcs: QUEUEABLE_RPCS });
  instance = { queue, engine: createSyncEngine({ queue, call, replay, isClosed: () => writeLocked() }) };
  return instance;
}

/** What this patient paid back that still waits on this phone, in birr. */
export function waitingRepaid(entries: readonly QueueEntry[], customerId: string): number {
  const cents = entries
    .filter((e) => e.state === "pending" && e.rpc === "record_repayment" && e.args.p_customer === customerId)
    .reduce((s, e) => s + Math.round(Number(e.args.p_amount ?? 0) * 100), 0);
  return cents / 100;
}

/** The close-and-bill error codes a replay can meet, as keys of the "offline" messages. */
export function closeErrorKey(message: string): string {
  for (const code of ["visit_closed", "lab_pending", "overpayment", "balance_due"]) {
    if (message.includes(code)) return `error_${code}`;
  }
  return "error_other";
}

/**
 * The bill for this visit still waiting on this phone, if any. A reload of the
 * saved visit page forgets the "queued" note; this lets the screen find it
 * again so the same visit is not billed a second time with a new reference.
 */
export function waitingBillFor(entries: readonly QueueEntry[], visitId: string): QueueEntry | undefined {
  return entries.find((e) => e.state === "pending" && e.rpc === "cl_close_visit_and_bill" && e.args.p_visit === visitId);
}

/** Visits whose bill waits on this phone (for the queue list). */
export function waitingVisitIds(entries: readonly QueueEntry[]): Set<string> {
  const ids = new Set<string>();
  for (const e of entries) {
    if (e.state === "pending" && e.rpc === "cl_close_visit_and_bill" && typeof e.args.p_visit === "string") ids.add(e.args.p_visit);
  }
  return ids;
}
