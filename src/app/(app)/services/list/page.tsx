import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { buttonVariants } from "@/components/ui/button";
import { defaultLocale, isLocale, locales } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { listServices, type ServiceDTO } from "@/server/dal/services";
import { getSession } from "@/server/dal/session";

const LANG_NAMES = { am: "አማርኛ", om: "Afaan Oromoo", en: "English" } as const;

/** The prices for the wall of the waiting room, on A4, in the language of the patients. */
export default async function PriceListPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const [{ lang: asked }, { tenant }, services, rawLocale] = await Promise.all([searchParams, getSession(), listServices(), getLocale()]);
  const screen = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const lang = isLocale(asked) ? asked : screen;
  const [t, p] = await Promise.all([getTranslations("services"), getTranslations({ locale: lang, namespace: "services" })]);
  const kinds = new Map<string, ServiceDTO[]>();
  for (const s of services) if (s.active && s.price > 0) kinds.set(s.kind, [...(kinds.get(s.kind) ?? []), s]);

  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 *:min-w-0 print:max-w-none">
      <Link href="/services" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-primary print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        {t("title")}
      </Link>
      <h1 className="text-[1.5625rem] leading-tight font-bold print:hidden">{t("wallTitle")}</h1>
      <nav aria-label={t("wallLanguage")} className="flex flex-wrap gap-2 print:hidden">
        {locales.map((l) => (
          <Link key={l} href={`/services/list?lang=${l}`} replace prefetch={false} lang={l} aria-current={l === lang ? "true" : undefined} className={cn(buttonVariants({ variant: l === lang ? "default" : "outline" }), "min-h-12")}>
            {LANG_NAMES[l]}
          </Link>
        ))}
      </nav>
      {kinds.size === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <>
          <PrintButton label={t("wallPrint")} />
          <article lang={lang} className="grid gap-5 rounded-md border bg-card p-5 print:border-0 print:p-0 print:text-lg">
            <header className="border-b pb-3 text-center">
              <p className="text-lg font-bold break-words print:text-2xl">{tenant.name}</p>
              <h2 className="text-xl font-bold print:text-3xl">{p("wallHeading")}</h2>
            </header>
            {[...kinds].map(([kind, list]) => (
              <section key={kind} aria-label={p(`kinds.${kind}`)} className="grid gap-1">
                <h3 className="font-bold break-after-avoid">{p(`kinds.${kind}`)}</h3>
                <ul className="divide-y">
                  {list.map((s) => (
                    <li key={s.id} className="flex break-inside-avoid items-baseline justify-between gap-4 py-2">
                      <span className="min-w-0 break-words">{s.name}</span>
                      <span className="num shrink-0 font-bold">{formatBirr(s.price, lang)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="num text-sm">{p("wallFrom", { date: formatEthiopianDate(new Date(), lang) })}</p>
          </article>
        </>
      )}
    </div>
  );
}
