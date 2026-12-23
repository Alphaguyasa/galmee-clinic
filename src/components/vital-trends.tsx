import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { HEIGHT, signed, vitalTrends, WIDTH, type Reading, type Trend } from "@/lib/vital-trend";

const UNITS: Record<Trend["key"], string> = { pressure: "", weight_kg: "kg", temperature: "°C", pulse: "/min", oxygen: "%", respiration: "/min", height_cm: "cm" };

/** One small drawing per kind of measurement taken more than once: how it went, the newest value and the change. */
export async function VitalTrends({ readings, locale }: { readings: Reading[]; locale: Locale }) {
  const trends = vitalTrends(readings);
  if (trends.length === 0) return null;
  const t = await getTranslations("care");
  const day = (iso: string) => formatEthiopianDate(iso, locale, { withEra: false });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {trends.map((x) => {
        const unit = UNITS[x.key];
        const [low, high] = [`${x.low}${unit && ` ${unit}`}`, `${x.high}${unit && ` ${unit}`}`];
        return (
          <figure key={x.key} className="grid gap-1 rounded-md border bg-card p-3">
            <figcaption className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold">{t(`short.${x.key}`)}</span>
              <span className="num font-bold whitespace-nowrap">
                {x.now}
                {unit ? ` ${unit}` : ""}
                {x.change !== null ? <span className="ml-2 text-sm font-normal text-muted-foreground">{signed(x.change)}</span> : null}
              </span>
            </figcaption>
            <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-20 w-full" role="img" aria-label={t("trendLabel", { name: t(`short.${x.key}`), count: x.count, from: day(x.first), to: day(x.last), low, high, now: `${x.now}${unit && ` ${unit}`}` })}>
              {x.lines.map((l, i) => (
                <g key={i}>
                  <polyline points={l.points.map((p) => `${p.x},${p.y}`).join(" ")} className={i === 0 ? "fill-none stroke-primary" : "fill-none stroke-muted-foreground"} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  {l.points.map((p, n) => (
                    <circle key={n} cx={p.x} cy={p.y} r={n === l.points.length - 1 ? 4.5 : 2.5} className={i === 0 ? "fill-primary" : "fill-muted-foreground"} />
                  ))}
                </g>
              ))}
            </svg>
            <p className="num flex justify-between gap-2 text-xs text-muted-foreground" aria-hidden>
              <span>{day(x.first)}</span>
              <span>{day(x.last)}</span>
            </p>
            <p className="num text-xs text-muted-foreground" aria-hidden>
              {t("lowHigh", { low, high })}
            </p>
          </figure>
        );
      })}
    </div>
  );
}
