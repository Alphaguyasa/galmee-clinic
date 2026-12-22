"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { QueueSheet } from "@/components/galmee/queue-sheet";
import { SyncChip } from "@/components/galmee/sync-chip";
import type { QueueEntry } from "@/lib/galmee/offline-queue";
import { useQueueEntries, useSyncState, useSyncTriggers } from "@/lib/galmee/use-sync-state";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { closeErrorKey, getOffline } from "@/lib/offline";

/** Header chip for bills waiting on this phone; tap opens the list. Replays on reconnect and refreshes the screen. */
export function OfflineSync({ role }: { role: string }) {
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : defaultLocale;
  const t = useTranslations("offline");
  const router = useRouter();
  const [{ queue, engine }] = useState(getOffline);
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(0);
  const state = useSyncState(engine);
  const entries = useQueueEntries(queue, engine, open);
  useSyncTriggers(
    engine,
    useCallback(() => router.refresh(), [router]),
  );

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const summarize = (e: QueueEntry) =>
    e.rpc === "record_repayment"
      ? t("queuedRepayment", { amount: formatBirr(Number(e.args.p_amount ?? 0), locale) })
      : t("queuedBill", { amount: formatBirr(Number(e.args.p_paid ?? 0), locale) });

  return (
    <>
      <SyncChip
        state={state}
        lang={locale}
        onOpen={() => {
          setNow(Date.now());
          setOpen(true);
        }}
      />
      <QueueSheet
        open={open}
        onClose={() => setOpen(false)}
        lang={locale}
        entries={entries}
        role={role}
        online={online}
        now={now}
        summarize={summarize}
        describeError={(message) => t(closeErrorKey(message))}
        onSendNow={() => void engine.replayNow()}
        onRetry={(seq) => void engine.retry(seq)}
        onDiscard={(e) => void engine.discard(e.seq)}
      />
    </>
  );
}
