"use client";

import { typedNumber } from "@/lib/galmee/typed-number";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CloudOff, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { closeAndBill } from "@/actions/visits";
import { CashGiven } from "@/components/galmee/cash-given";
import { BirrInput } from "@/components/galmee/birr-input";
import { Sheet } from "@/components/galmee/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { EthDateFields } from "@/components/galmee/period-picker";
import { addisDay, isoToEth, shiftDay } from "@/lib/galmee/eth-calendar";
import { fieldsToDay } from "@/lib/galmee/period-picker";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { QueueClosedError } from "@/lib/galmee/offline-sync";
import { useBilling } from "@/lib/galmee/use-billing";
import { useSyncState } from "@/lib/galmee/use-sync-state";
import { closeErrorKey, getOffline, waitingBillFor } from "@/lib/offline";
import { closeVisitSchema, PAY_METHODS } from "@/server/validation";

const ERROR_KEYS: Record<string, string> = {
  closed: "errorClosed",
  labPending: "billErrorLab",
  overpayment: "billErrorOver",
  balanceDue: "billErrorBalance",
  locked: "errorLocked",
  reference: "billErrorReference",
  amount: "billErrorAmount",
};

/** Parse what the cashier typed, for the live "left on credit" line only; the database does the real math. */
function typedAmount(raw: string): number | null {
  const n = typedNumber(raw);
  return n !== null && n < 1e9 ? n : null;
}

/**
 * Close the visit and take the money: paid now by cash or Telebirr, any rest
 * goes to the patient's credit (owner or manager only, the database enforces it).
 */
export function CloseVisit({
  visitId,
  total,
  canCredit,
  labPending,
}: {
  visitId: string;
  total: number;
  canCredit: boolean;
  labPending: boolean;
}) {
  const t = useTranslations("visit");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const [open, setOpen] = useState(false);
  const [paid, setPaid] = useState(total.toFixed(2));
  const [method, setMethod] = useState<(typeof PAY_METHODS)[number]>("cash");
  const [reference, setReference] = useState("");
  const [due, setDue] = useState("");
  const [closeRef] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);
  const router = useRouter();
  const tOff = useTranslations("offline");
  const [{ queue, engine }] = useState(getOffline);
  const syncState = useSyncState(engine);
  const [waitingOnPhone, setWaitingOnPhone] = useState(false);
  const sawWaiting = useRef(false);

  // A bill for this visit may already wait on this phone (the page was reloaded from its saved
  // copy while offline). Re-checked whenever the queue changes: it clears once the bill lands,
  // and a refused bill frees the button again.
  useEffect(() => {
    let live = true;
    void queue.list("pending").then((entries) => {
      if (!live) return;
      const found = Boolean(waitingBillFor(entries, visitId));
      setWaitingOnPhone(found);
      if (found) sawWaiting.current = true;
      else if (sawWaiting.current) {
        // It was waiting and has left the line (recorded or refused): show the button again.
        sawWaiting.current = false;
        setQueued(false);
      }
    });
    return () => {
      live = false;
    };
  }, [queue, visitId, syncState]);
  const waiting = queued || waitingOnPhone;
  const { locked } = useBilling();

  /** No network: keep the bill on this phone; the same close_ref makes the replay safe. */
  async function queueBill(input: { visitId: string; paid: string; method: string; reference: string; due: string; closeRef: string }) {
    const parsed = closeVisitSchema.safeParse(input);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setError(t(field === "reference" ? "billErrorReference" : field === "paid" ? "billErrorAmount" : "errorGeneric"));
      return;
    }
    const d = parsed.data;
    const r = await engine
      .callOrQueue("cl_close_visit_and_bill", {
        p_visit: d.visitId,
        p_paid: d.paid,
        p_method: d.method,
        p_reference: d.reference ?? null,
        p_due: d.due ?? null,
        p_client_ref: d.closeRef,
      })
      .catch((e: unknown) => (e instanceof QueueClosedError ? null : Promise.reject(e)));
    if (r === null) return setError(t("errorLocked"));
    if (r.status === "queued") setQueued(true);
    else if (r.status === "ok") {
      setOpen(false);
      router.refresh();
    } else setError(tOff(closeErrorKey(r.error.message)));
  }

  const amount = typedAmount(paid);
  const left = amount === null ? null : Math.round((total - amount) * 100) / 100;
  const over = left !== null && left < 0;
  const credit = left !== null && left > 0;

  const openSheet = () => {
    setPaid(total.toFixed(2));
    setError(null);
    setOpen(true);
  };

  return (
    <>
      {labPending ? <p className="text-sm text-muted-foreground">{t("billLabWaiting")}</p> : null}
      {waiting ? <p className="text-sm text-muted-foreground">{tOff("billWaiting")}</p> : null}
      {locked ? <p className="text-sm font-medium text-destructive">{t("errorLocked")}</p> : null}
      <Button type="button" className="h-12 w-full" disabled={labPending || waiting || locked} onClick={openSheet}>
        <ReceiptText aria-hidden />
        {t("closeAndBill")}
      </Button>

      <Sheet open={open} onClose={() => setOpen(false)} title={t("closeAndBill")} closeLabel={t("billCancel")}>
        {queued ? (
          <div className="grid gap-4">
            <p role="status" className="flex items-start gap-2 rounded-md border border-warning p-3">
              <CloudOff className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
              {tOff("billQueued", { amount: formatBirr(amount ?? 0, locale) })}
            </p>
            <Button type="button" variant="outline" className="h-12" onClick={() => setOpen(false)}>
              {tOff("done")}
            </Button>
          </div>
        ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const input = { visitId, paid, method, reference, due: credit ? due : "", closeRef };
              if (!navigator.onLine) return queueBill(input);
              let r;
              try {
                r = await closeAndBill(input);
              } catch {
                // The request did not get through (network dropped): keep the bill on this phone.
                return queueBill(input);
              }
              if (r.ok) setOpen(false);
              else setError(t(ERROR_KEYS[r.code] ?? "errorGeneric"));
            });
          }}
        >
          <div className="flex items-baseline justify-between rounded-md bg-band px-3 py-2">
            <span className="font-semibold">{t("total")}</span>
            <span className="num text-xl font-bold">{formatBirr(total, locale)}</span>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="paid">{t("billPaid")}</Label>
            <BirrInput
              id="paid"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
              unitLabel={t("birr")}
              aria-invalid={amount === null || over}
              aria-describedby="left-line"
              required
            />
            <p id="left-line" className="text-sm" aria-live="polite">
              {amount === null ? (
                <span className="text-destructive">{t("billErrorAmount")}</span>
              ) : over ? (
                <span className="text-destructive">{t("billErrorOver")}</span>
              ) : credit ? (
                <span className="font-medium text-warning">
                  {t("billLeft", { amount: formatBirr(left, locale) })}
                </span>
              ) : (
                <span className="text-muted-foreground">{t("billPaidInFull")}</span>
              )}
            </p>
          </div>

          {amount !== null && amount > 0 ? (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{t("billMethod")}</legend>
              <div className="grid grid-cols-2 gap-2">
                {PAY_METHODS.map((m) => (
                  <label
                    key={m}
                    className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border bg-card font-medium has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
                  >
                    <input
                      type="radio"
                      name="method"
                      value={m}
                      checked={method === m}
                      onChange={() => setMethod(m)}
                      className="size-4 accent-primary"
                    />
                    {t(`billMethods.${m}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {method === "telebirr" && amount !== null && amount > 0 ? (
            <div className="grid gap-2">
              <Label htmlFor="reference">{t("billReference")}</Label>
              <Input
                id="reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                maxLength={60}
                className="num uppercase"
                required
              />
            </div>
          ) : null}

          {credit ? (
            canCredit ? (
              // Pay-back day in the Ethiopian calendar (or none).
              <div className="grid gap-2">
                {due ? (
                  <>
                    <EthDateFields legend={t("billDue")} lang={locale} today={shiftDay(addisDay(), 366)} value={isoToEth(due)} onChange={(e) => setDue(fieldsToDay(e))} />
                    <p className="text-sm font-semibold">{formatEthiopianDate(due, locale)}</p>
                    <Button type="button" variant="ghost" className="min-h-12 justify-self-start px-0 underline underline-offset-4" onClick={() => setDue("")}>
                      {t("billDueRemove")}
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium">
                      {t("billDue")} <span className="font-normal text-muted-foreground">{t("billOptional")}</span>
                    </p>
                    <Button type="button" variant="outline" className="min-h-12 justify-self-start" onClick={() => setDue(shiftDay(addisDay(), 7))}>
                      {t("billDueAdd")}
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <p className="rounded-md border border-warning bg-warning/10 p-3 text-sm">{t("billErrorBalance")}</p>
            )
          ) : null}

          {method === "cash" && amount !== null && amount > 0 && !over ? <CashGiven key={amount} total={amount} lang={locale} birr={(n) => formatBirr(n, locale)} /> : null}

          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="h-12" disabled={pending || amount === null || over || (credit && !canCredit)}>
            {pending ? t("billSaving") : credit ? t("billConfirmCredit") : t("billConfirm")}
          </Button>
        </form>
        )}
      </Sheet>
    </>
  );
}
