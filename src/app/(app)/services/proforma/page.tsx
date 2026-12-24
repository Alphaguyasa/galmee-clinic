import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { ProformaMaker } from "@/components/galmee/proforma-maker";
import { defaultLocale, isLocale } from "@/i18n/config";
import { isoToEth } from "@/lib/galmee/eth-calendar";
import { newProforma, proformaNumber, proformaStrings } from "@/lib/galmee/proforma";
import { listServices } from "@/server/dal/services";
import { getSession } from "@/server/dal/session";
import { clinicToday } from "@/server/dal/visits";

/** A price offer for a factory, a school or an insurance that sends its people here, from the clinic's own prices. */
export default async function ProformaPage() {
  const [{ tenant, userId }, services, t, rawLocale] = await Promise.all([getSession(), listServices(), getTranslations("services"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const today = clinicToday();
  const s = proformaStrings(locale);

  return (
    <div className="grid max-w-2xl grid-cols-1 gap-5 print:max-w-none">
      <div className="grid gap-1 print:hidden">
        <Link href="/services" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-primary">
          <ArrowLeft className="size-4" aria-hidden />
          {t("title")}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{s.title}</h1>
        <p className="text-muted-foreground">{s.intro}</p>
      </div>
      <ProformaMaker
        lang={locale}
        scope={`clinic:${tenant.id}:${userId}`}
        today={today}
        business={{ name: tenant.name, logoUrl: tenant.logoUrl }}
        start={newProforma({ number: proformaNumber(isoToEth(today), 1), lang: locale })}
        prices={services.filter((x) => x.active && x.price > 0).map((x) => ({ name: x.name, price: x.price }))}
      />
    </div>
  );
}
