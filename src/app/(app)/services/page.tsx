import { getLocale, getTranslations } from "next-intl/server";
import { ListChecks } from "lucide-react";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListSheet } from "@/components/galmee/list-row";
import { ServiceActions } from "@/components/service-actions";
import { ServiceForm } from "@/components/service-form";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { listServices } from "@/server/dal/services";
import { getSession } from "@/server/dal/session";

/** The price list every visit is billed from. Owner and manager edit it; reception reads it. */
export default async function ServicesPage() {
  const [{ profile }, services, t, rawLocale] = await Promise.all([
    getSession(),
    listServices(),
    getTranslations("services"),
    getLocale(),
  ]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const canEdit = profile.role !== "staff";

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_20rem] md:items-start">
      <div className="grid gap-4">
        <div className="grid gap-1">
          <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("intro")}</p>
        </div>
        {services.length === 0 ? (
          <EmptyState icon={ListChecks} message={canEdit ? t("empty") : t("emptyStaff")} />
        ) : (
          <ListSheet aria-label={t("title")}>
            {services.map((s) => (
              <li key={s.id} className={cn("grid gap-2 p-3", !s.active && "bg-muted/50")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-0.5">
                    <p className="font-semibold break-words">{s.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {t(`kinds.${s.kind}`)}
                      {s.active ? null : ` · ${t("inactive")}`}
                    </p>
                  </div>
                  <span className="num shrink-0 font-semibold">{formatBirr(s.price, locale)}</span>
                </div>
                {canEdit ? <ServiceActions service={s} /> : null}
              </li>
            ))}
          </ListSheet>
        )}
      </div>
      {canEdit ? (
        <section aria-labelledby="add-service" className="grid gap-3 rounded-md border bg-card p-4">
          <h2 id="add-service" className="text-lg font-bold">
            {t("addTitle")}
          </h2>
          <ServiceForm />
        </section>
      ) : null}
    </div>
  );
}
