import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { HEIGHT, labTrends, signed, vitalTrends, WIDTH, type LabReading, type Reading, type Trend } from "@/lib/vital-trend";

const UNITS: Record<Trend["key"], string> = { pressure: "", weight_kg: "kg", temperature: "°C", pulse: "/min", oxygen: "%", respiration: "/min", height_cm: "cm" };

/** One small drawing: how it went, the newest value, the change since the one before, the lowest and the highest. */
async function TrendFigure({ name, unit, x, locale }: { name: string; unit: string; x: Omit<Trend, "key">; locale: Locale }) {
  const t = await getTranslations("care");
  const day = (iso: string) => formatEthiopianDate(iso, locale, { withEra: false });
  const withUnit = (v: string | number) => (unit ? `${v} ${unit}` : String(v));
  const [low, high] = [withUnit(x.low), withUnit(x.high)];
  return (
    <figure className="grid min-w-0 gap-1 rounded-md border bg-card p-3">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold break-words">{name}</span>
        <span className="num font-bold whitespace-nowrap">
          {withUnit(x.now)}
          {x.change !== null ? <span className="ml-2 text-sm font-normal text-muted-foreground">{signed(x.change)}</span> : null}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-20 w-full" role="img" aria-label={t("trendLabel", { name, count: x.count, from: day(x.first), to: day(x.last), low, high, now: withUnit(x.now) })}>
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
}

/** Vital signs taken more than once. */
export async function VitalTrends({ readings, locale }: { readings: Reading[]; locale: Locale }) {
  const trends = vitalTrends(readings);
  if (trends.length === 0) return null;
  const t = await getTranslations("care");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {trends.map((x) => (
        <TrendFigure key={x.key} name={t(`short.${x.key}`)} unit={UNITS[x.key]} x={x} locale={locale} />
      ))}
    </div>
  );
}

/** Lab results with a number, measured more than once. */
export function LabTrends({ readings, locale }: { readings: LabReading[]; locale: Locale }) {
  const trends = labTrends(readings);
  if (trends.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {trends.map((x) => (
        <TrendFigure key={`${x.name}|${x.unit}`} name={x.name} unit={x.unit} x={x} locale={locale} />
      ))}
    </div>
  );
}
