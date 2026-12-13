"use client";

import { createOfflineQueue, type OfflineQueue, type QueueEntry } from "@/lib/galmee/offline-queue";
import { createSyncEngine, type RpcCall, type SyncEngine } from "@/lib/galmee/offline-sync";
import { createClient } from "@/lib/supabase/client";

/** Money RPCs that may wait on this phone for the network. */
export const QUEUEABLE_RPCS = ["cl_close_visit_and_bill"] as const;

/**
 * The kit fixes one `p_client_ref` per action before the first try; close-and-bill keeps that
 * idempotency key in `p_close_ref`, so it is renamed on the way out.
 */
export function toRpcArgs(rpc: string, args: Record<string, unknown>): Record<string, unknown> {
  if (rpc !== "cl_close_visit_and_bill") return args;
  const { p_client_ref, ...rest } = args;
  return { ...rest, p_close_ref: p_client_ref };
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
  const queue = createOfflineQueue({ dbName: "galmee-clinic-queue", rpcs: QUEUEABLE_RPCS });
  instance = { queue, engine: createSyncEngine({ queue, call }) };
  return instance;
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
