"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { chooseVisitDoctor } from "@/actions/visits";
import { Label } from "@/components/ui/label";
import { useBilling } from "@/lib/galmee/use-billing";

/** Whose visit this is. Chosen by reception or the doctor; after the bill only by the owner or a manager. */
export function VisitDoctor({ visitId, doctorId, doctors }: { visitId: string; doctorId: string | null; doctors: { userId: string; fullName: string }[] }) {
  const t = useTranslations("visit");
  const { locked } = useBilling();
  const [chosen, setChosen] = useState(doctorId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-1">
      <Label htmlFor="visit-doctor">{t("doctor")}</Label>
      <select
        id="visit-doctor"
        value={chosen}
        disabled={pending || locked}
        onChange={(e) => {
          const next = e.target.value;
          const before = chosen;
          setChosen(next);
          setError(null);
          start(async () => {
            const r = await chooseVisitDoctor({ visitId, doctorId: next }).catch(() => ({ ok: false, code: "generic" }) as const);
            if (r.ok) return;
            setChosen(before);
            setError(t(r.code === "notAllowed" ? "doctorNotAllowed" : "errorGeneric"));
          });
        }}
        className="h-12 w-full rounded-md border border-input bg-card px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <option value="">{t("doctorNone")}</option>
        {/* A doctor who left stays readable on old visits. */}
        {doctorId && !doctors.some((d) => d.userId === doctorId) ? <option value={doctorId}>{t("doctorFormer")}</option> : null}
        {doctors.map((d) => (
          <option key={d.userId} value={d.userId}>
            {d.fullName}
          </option>
        ))}
      </select>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
