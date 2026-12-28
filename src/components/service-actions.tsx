"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { toggleService } from "@/actions/services";
import { ServiceForm } from "@/components/service-form";
import { Button } from "@/components/ui/button";
import { TapForm } from "@/components/galmee/tap-form";

type Service = { id: string; name: string; kind: "consultation" | "lab" | "procedure" | "other"; price: number; active: boolean };

/** Under a line of the price list, for the owner and managers: change it, or stop offering it. */
export function ServiceActions({ service }: { service: Service }) {
  const t = useTranslations("services");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-label={open ? undefined : t("editFor", { name: service.name })} onClick={() => setOpen(!open)}>
          {open ? t("cancel") : t("edit")}
        </Button>
        <TapForm action={toggleService}>
          <input type="hidden" name="id" value={service.id} />
          <input type="hidden" name="active" value={String(!service.active)} />
          <Button type="submit" variant="ghost" size="sm" aria-label={`${service.active ? t("deactivate") : t("activate")}: ${service.name}`}>
            {service.active ? t("deactivate") : t("activate")}
          </Button>
        </TapForm>
      </div>
      {open ? <ServiceForm service={service} onSaved={close} /> : null}
    </div>
  );
}
