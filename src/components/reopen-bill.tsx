"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { correctBill } from "@/actions/bills";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBilling } from "@/lib/galmee/use-billing";

const REASONS = ["services", "money", "patient", "other"] as const;
const choice = "flex min-h-12 cursor-pointer items-center gap-3 rounded-md border bg-card px-3 py-2 has-checked:border-primary has-checked:bg-secondary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50";

/** Under a closed bill, for the owner and managers: open the visit again to put the bill right. */
export function ReopenBill({ visitId }: { visitId: string }) {
  const t = useTranslations("billFix");
  const router = useRouter();
  const { locked } = useBilling();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<(typeof REASONS)[number] | null>(null);
  const [other, setOther] = useState("");
  const [error, setError] = useState<string | null>(locked ? "locked" : null);
  const [pending, start] = useTransition();
  const reason = picked === "other" ? other.trim() : picked ? t(`reasons.${picked}`) : "";

  if (!open)
    return (
      <Button type="button" variant="outline" className="h-auto min-h-12 justify-self-start whitespace-normal" onClick={() => setOpen(true)}>
        {t("link")}
      </Button>
    );
  return (
    <form
      className="grid gap-4 border-t pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.length < 3) return setError("reason");
        setError(null);
        start(async () => {
          const r = await correctBill({ visitId, reason }).catch(() => ({ ok: false, code: "generic" }) as const);
          if (r.ok) router.refresh();
          else setError(r.code);
        });
      }}
    >
      <div className="grid gap-1">
        <h3 className="font-semibold">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("explain")}</p>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">{t("why")}</legend>
        {REASONS.map((r) => (
          <label key={r} className={choice}>
            <input type="radio" name="reason" checked={picked === r} onChange={() => setPicked(r)} className="size-5 shrink-0 accent-primary" />
            {t(`reasons.${r}`)}
          </label>
        ))}
        {picked === "other" ? <Input aria-label={t("why")} maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} className="h-12" /> : null}
      </fieldset>
      {error ? <p role="alert" className="font-semibold text-urgent">{t(`errors.${error}`)}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || locked} aria-busy={pending} className="h-auto min-h-12 whitespace-normal">
          {t("yes")}
        </Button>
        <Button type="button" variant="outline" className="min-h-12" disabled={pending} onClick={() => setOpen(false)}>
          {t("no")}
        </Button>
      </div>
    </form>
  );
}
