"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CloudOff } from "lucide-react";
import { useSyncState } from "@/lib/galmee/use-sync-state";
import { getOffline, waitingVisitIds } from "@/lib/offline";

const WaitingBills = createContext<ReadonlySet<string>>(new Set());

/** Reads the bills waiting on this phone once for the whole list, and again whenever the queue changes. */
export function WaitingBillsProvider({ children }: { children: React.ReactNode }) {
  const [{ queue, engine }] = useState(getOffline);
  const state = useSyncState(engine);
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    let live = true;
    void queue.list("pending").then((entries) => {
      if (live) setIds(waitingVisitIds(entries));
    });
    return () => {
      live = false;
    };
  }, [queue, state]);
  return <WaitingBills.Provider value={ids}>{children}</WaitingBills.Provider>;
}

/** "Bill waiting" next to a queue row whose bill is kept on this phone until the internet is back. */
export function WaitingBillMark({ visitId }: { visitId: string }) {
  const t = useTranslations("offline");
  if (!useContext(WaitingBills).has(visitId)) return null;
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-sm whitespace-nowrap border border-warning px-1.5 text-xs font-medium text-warning">
      <CloudOff className="size-3.5" aria-hidden />
      {t("waitingMark")}
    </span>
  );
}
