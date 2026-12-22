"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownToLine, MessageSquareText } from "lucide-react";
import { requeue, sendTicket } from "@/actions/visits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** On an open visit of today: text the queue number once, or move a patient who missed their turn to the end. */
export function QueueTicket({
  visitId,
  patientName,
  phone,
  sentAt,
  waiting,
}: {
  visitId: string;
  patientName: string;
  phone: string | null;
  /** Clock time the ticket SMS was asked for, or null. */
  sentAt: string | null;
  /** Still waiting (a ticket makes no sense once the patient is with the doctor). */
  waiting: boolean;
}) {
  const t = useTranslations("queue.call");
  const [pending, start] = useTransition();
  const [number, setNumber] = useState(phone ?? "");
  const [note, setNote] = useState<{ failed: boolean; field: boolean; text: string } | null>(null);

  const hasTicket = waiting || sentAt !== null;

  const failed = (code: "empty" | "moved" | "notWaiting" | "ticketSent" | "badPhone" | "notAllowed" | "generic") =>
    setNote({ failed: true, field: code === "badPhone", text: t(`errors.${code}`) });

  return (
    <section aria-label={hasTicket ? t("ticketTitle") : t("missed")} className="grid gap-3 rounded-md border bg-card p-4">
      {hasTicket ? <h2 className="text-lg font-bold">{t("ticketTitle")}</h2> : null}
      {sentAt ? (
        <p className="text-sm">{t("ticketDone", { time: sentAt })}</p>
      ) : waiting ? (
        <form
          className="grid gap-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setNote(null);
              const r = await sendTicket({ visitId, phone: number }).catch(() => ({ ok: false as const, code: "generic" as const }));
              if (!r.ok) failed(r.code);
            });
          }}
        >
          <Label htmlFor="ticketPhone">{t("ticketPhone")}</Label>
          <Input
            id="ticketPhone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="09…"
            className="num"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            aria-invalid={note?.field || undefined}
            aria-describedby={note?.field ? "ticket-hint ticket-note" : "ticket-hint"}
          />
          <p id="ticket-hint" className="text-sm text-muted-foreground">
            {t("ticketHint")}
          </p>
          <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>
            <MessageSquareText aria-hidden />
            {pending ? t("ticketSending") : t("ticketSend")}
          </Button>
        </form>
      ) : null}
      <div className={hasTicket ? "grid gap-1.5 border-t pt-3" : "grid gap-1.5"}>
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal"
          disabled={pending}
              onClick={() =>
            start(async () => {
              setNote(null);
              const r = await requeue(visitId).catch(() => ({ ok: false as const, code: "generic" as const }));
              if (r.ok) setNote({ failed: false, field: false, text: t("requeued", { no: r.queueNo }) });
              else failed(r.code);
            })
          }
        >
          <ArrowDownToLine aria-hidden />
          {t("missed")}
          <span className="sr-only"> ({patientName})</span>
        </Button>
        {sentAt ? <p className="text-sm text-muted-foreground">{t("ticketNew")}</p> : null}
      </div>
      <p id="ticket-note" role={note?.failed ? "alert" : "status"} className={note?.failed ? "text-sm font-medium text-destructive" : "text-sm font-medium empty:hidden"}>
        {note?.text}
      </p>
    </section>
  );
}
