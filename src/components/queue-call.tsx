"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownToLine, BellRing } from "lucide-react";
import { callNext, requeue } from "@/actions/visits";
import { Button } from "@/components/ui/button";

type Person = { visitId: string; queueNo: number; name: string };

/** Above the queue: who is with the doctor, one button to call the next number, and who missed their turn. */
export function QueueCall({ serving, current, next, passed }: { serving: number; current: Person | null; next: Person | null; passed: Person[] }) {
  const t = useTranslations("queue.call");
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ failed: boolean; text: string } | null>(null);

  const run = (work: () => ReturnType<typeof callNext>, done: "called" | "requeued") =>
    start(async () => {
      setNote(null);
      // A dropped connection rejects the call; it must not take the whole queue screen down.
      const r = await work().catch(() => ({ ok: false as const, code: "generic" as const }));
      setNote(r.ok ? { failed: false, text: t(done, { no: r.queueNo }) } : { failed: true, text: t(`errors.${r.code}`) });
    });

  const missed = (p: Person) => (
    <Button
      type="button"
      variant="outline"
      className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal"
      disabled={pending}
      aria-label={t("missedFor", { name: p.name })}
      onClick={() => run(() => requeue(p.visitId), "requeued")}
    >
      <ArrowDownToLine aria-hidden />
      {t("missed")}
    </Button>
  );

  return (
    <section aria-label={t("serving")} className="grid gap-3 rounded-md border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="num grid min-h-14 min-w-14 shrink-0 place-items-center rounded-md border-2 border-primary px-2 text-3xl font-bold text-primary">
          {serving > 0 ? serving : "–"}
        </span>
        <div className="grid min-w-0 gap-0.5">
          <p className="text-sm text-muted-foreground">{serving > 0 ? t("serving") : t("servingNone")}</p>
          {current ? <p className="font-semibold break-words">{current.name}</p> : null}
        </div>
      </div>
      {next ? (
        <div className="grid gap-2">
          <p className="break-words">{t("nextIs", { no: next.queueNo, name: next.name })}</p>
          <Button type="button" size="lg" className="w-full" disabled={pending} onClick={() => run(() => callNext(serving), "called")}>
            <BellRing aria-hidden />
            {pending ? t("calling") : t("callNext", { no: next.queueNo })}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("nobodyWaiting")}</p>
      )}
      {current ? missed(current) : null}
      {passed.length > 0 ? (
        <div className="grid gap-2 border-t pt-3">
          <h2 className="text-sm font-semibold">{t("passed")}</h2>
          <ul className="grid gap-3">
            {passed.map((p) => (
              <li key={p.visitId} className="grid gap-1.5">
                <span className="break-words">
                  <span className="num font-bold">{p.queueNo}</span> {p.name}
                </span>
                {missed(p)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p role={note?.failed ? "alert" : "status"} className={note?.failed ? "text-sm font-medium text-destructive" : "text-sm font-medium empty:hidden"}>
        {note?.text}
      </p>
    </section>
  );
}
