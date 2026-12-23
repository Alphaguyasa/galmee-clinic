"use client";

import { typedNumber } from "@/lib/galmee/typed-number";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { HandCoins } from "lucide-react";
import { payBalance } from "@/actions/repayments";
import { BirrInput } from "@/components/galmee/birr-input";
import { Sheet } from "@/components/galmee/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultLocale, isLocale } from "@/i18n/config";
import { QueueClosedError } from "@/lib/galmee/offline-sync";
import { useBilling } from "@/lib/galmee/use-billing";
import { useSyncState } from "@/lib/galmee/use-sync-state";
import { formatBirr } from "@/lib/money";
import { getOffline, waitingRepaid } from "@/lib/offline";
import { PAY_METHODS, repaymentSchema } from "@/server/validation";

const ERROR_KEYS: Record<string, string> = {
  tooMuch: "payErrorTooMuch",
  nothingOwed: "payErrorNothing",
  amount: "payErrorAmount",
  reference: "payErrorReference",
  locked: "errorLocked",
};

function typedAmount(raw: string): number | null {
  const n = typedNumber(raw);
  return n !== null && n > 0 && n < 1e9 ? n : null;
}

/** A patient pays off all or part of what they owe, by cash or Telebirr. */
export function PayBalance({ patientId, customerId, owed: onServer }: { patientId: string; customerId: string; owed: number }) {
  const t = useTranslations("card");
  const tVisit = useTranslations("visit");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const { locked } = useBilling();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [{ queue, engine }] = useState(getOffline);
  const syncState = useSyncState(engine);
  const [waiting, setWaiting] = useState(0);
  // What was paid without network and still waits here: the saved page does not know it.
  useEffect(() => {
    let live = true;
    queue
      .list("pending")
      .then((entries) => live && setWaiting(waitingRepaid(entries, customerId)))
      .catch(() => {}); // no storage on this browser: nothing can be waiting
    return () => {
      live = false;
    };
  }, [queue, customerId, syncState]);
  const owed = Math.max(0, Math.round((onServer - waiting) * 100) / 100);
  const [amount, setAmount] = useState(owed.toFixed(2));
  const [method, setMethod] = useState<(typeof PAY_METHODS)[number]>("cash");
  const [reference, setReference] = useState("");
  const [clientRef, setClientRef] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const value = typedAmount(amount);
  const over = value !== null && value > owed;
  const left = value === null || over ? null : Math.round((owed - value) * 100) / 100;

  /** No network: the payment waits on this phone; the same reference makes sending it again safe. */
  async function keepOnPhone(input: { patientId: string; amount: string; method: string; reference: string; clientRef: string }) {
    const parsed = repaymentSchema.safeParse(input);
    if (!parsed.success) return setError(t(parsed.error.issues[0]?.path[0] === "reference" ? "payErrorReference" : "payErrorAmount"));
    try {
      const r = await engine.callOrQueue("record_repayment", {
        p_customer: customerId,
        p_amount: parsed.data.amount,
        p_method: parsed.data.method,
        p_reference: parsed.data.reference ?? null,
        p_client_ref: parsed.data.clientRef,
      });
      if (r.status === "rejected") return setError(t("payErrorGeneric"));
      setDone(t(r.status === "queued" ? "paidOnPhone" : "paidDone", { amount: formatBirr(parsed.data.amount, locale) }));
      setOpen(false);
      if (r.status === "ok") router.refresh();
    } catch (e) {
      setError(t(e instanceof QueueClosedError ? "errorLocked" : "payErrorGeneric"));
    }
  }

  return (
    <>
      {waiting > 0 ? <p className="text-sm font-medium text-warning">{t("payWaiting", { amount: formatBirr(waiting, locale) })}</p> : null}
      {locked ? <p className="text-sm font-medium text-destructive">{t("errorLocked")}</p> : null}
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full"
        disabled={locked || owed === 0}
        onClick={() => {
          setAmount(owed.toFixed(2));
          setError(null);
          setDone(null);
          setClientRef(crypto.randomUUID());
          setOpen(true);
        }}
      >
        <HandCoins aria-hidden />
        {t("pay")}
      </Button>
      {done ? (
        <p role="status" className="text-sm font-medium">
          {done}
        </p>
      ) : null}

      <Sheet open={open} onClose={() => setOpen(false)} title={t("pay")} closeLabel={tVisit("billCancel")}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const input = { patientId, amount, method, reference, clientRef };
              let r;
              try {
                if (!navigator.onLine || waiting > 0) return await keepOnPhone(input);
                r = await payBalance(input);
              } catch {
                return keepOnPhone(input); // the request did not get through
              }
              if (r.ok) {
                setDone(t("paidDone", { amount: formatBirr(value ?? 0, locale) }));
                setOpen(false);
              } else setError(t(ERROR_KEYS[r.code] ?? "payErrorGeneric"));
            });
          }}
        >
          <div className="flex items-baseline justify-between rounded-md bg-band px-3 py-2">
            <span className="font-semibold">{t("balance")}</span>
            <span className="num text-xl font-bold">{formatBirr(owed, locale)}</span>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="pay-amount">{t("payAmount")}</Label>
            <BirrInput
              id="pay-amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              unitLabel={tVisit("birr")}
              aria-invalid={value === null || over}
              aria-describedby="pay-left"
              required
            />
            <p id="pay-left" className="text-sm" aria-live="polite">
              {value === null ? (
                <span className="text-destructive">{t("payErrorAmount")}</span>
              ) : over ? (
                <span className="text-destructive">{t("payErrorTooMuch")}</span>
              ) : left && left > 0 ? (
                <span className="font-medium text-warning">{t("payLeft", { amount: formatBirr(left, locale) })}</span>
              ) : (
                <span className="text-muted-foreground">{t("payClears")}</span>
              )}
            </p>
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{tVisit("billMethod")}</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAY_METHODS.map((m) => (
                <label
                  key={m}
                  className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border bg-card font-medium has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
                >
                  <input
                    type="radio"
                    name="pay-method"
                    value={m}
                    checked={method === m}
                    onChange={() => setMethod(m)}
                    className="size-4 accent-primary"
                  />
                  {tVisit(`billMethods.${m}`)}
                </label>
              ))}
            </div>
          </fieldset>

          {method === "telebirr" ? (
            <div className="grid gap-2">
              <Label htmlFor="pay-reference">{tVisit("billReference")}</Label>
              <Input
                id="pay-reference"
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

          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="h-12" disabled={pending || value === null || over}>
            {pending ? tVisit("billSaving") : t("payConfirm")}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
