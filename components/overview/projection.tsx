"use client";

/**
 * Projection
 *
 * "If it goes on like this, how many views in X months?" The reader picks the
 * months and how many profiles post; the pace comes from the real weeks.
 */

import { Bracket, Chip, DotBlock, Leader } from "@/components/nucleo/ui";
import { METRIC_LABELS } from "@/components/overview/labels";
import type { FollowerChartPoint } from "@/components/follower-chart";
import { formatCompact } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { METRICS, type InsightPost, type Metric } from "@/lib/overview-insights";
import {
  currentPace,
  followersPerDay,
  paceMargin,
  pastMonths,
  projectMonths,
  recentTrend,
} from "@/lib/projection";
import { useState } from "react";

const MONTH_OPTIONS = [1, 3, 6, 12];
const MAX_PROFILES = 50;
// Month names that fit under the bars on a phone.
const MAX_LABELS = 9;

export default function Projection({
  posts,
  loading,
  followers,
  followerHistory,
}: {
  posts: InsightPost[];
  /** True while older posts are still arriving. */
  loading: boolean;
  followers: number | null;
  followerHistory: FollowerChartPoint[];
}) {
  const { t, locale } = useI18n();
  const [now] = useState(() => new Date());
  const [months, setMonths] = useState(6);
  const [wanted, setWanted] = useState<number | null>(null);
  const [useTrend, setUseTrend] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const pace = loading ? null : currentPace(posts, now);
  // Views when Instagram reports them; otherwise the closest number there is.
  const metric: Metric =
    (["views", "reach", "likes"] as const).find((name) => pace?.perWeek[name] != null) ?? "likes";
  const perWeek = pace?.perWeek[metric];

  if (!pace || perWeek == null) {
    return (
      <section className="border-t border-border pt-4">
        <Bracket>{t("Projection")}</Bracket>
        {loading ? (
          <DotBlock className="mt-4 h-[210px]" />
        ) : (
          <p className="mt-1 text-muted">
            {t("The projection needs at least two full weeks of posts.")}
          </p>
        )}
      </section>
    );
  }

  const profiles = wanted ?? pace.profiles;
  const scale = profiles / pace.profiles;
  const trend = recentTrend(posts, metric, now);
  const steady = projectMonths({ perWeek, months, scale, now });
  const trending = trend && projectMonths({ perWeek, trend, months, scale, now });
  const total = (list: typeof steady) => list.reduce((all, month) => all + month.value, 0);
  const projected = useTrend && trending ? trending : steady;

  const past = pastMonths(posts, metric, now);
  const bars = [
    ...past.map((month) => ({ ...month, future: false })),
    ...projected.map((month) => ({ ...month, future: true })),
  ];
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  // A choice made with more months on screen may no longer exist.
  const at = Math.min(picked ?? bars.length - 1, bars.length - 1);
  const labelStep = Math.ceil(bars.length / MAX_LABELS);

  const monthName = (date: Date, style: "short" | "long" = "short") =>
    date.toLocaleDateString(locale, { month: style });
  const last = projected[projected.length - 1].start;
  const period = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" }).formatRange(
    projected[0].start,
    last
  );
  const margin = paceMargin(posts, metric, now) / perWeek;
  const around = (ratio: number) =>
    formatCompact(Math.max(0, total(steady) * (1 + ratio)), locale);

  const end = new Date(last.getFullYear(), last.getMonth() + 1, 1);
  const days = (end.getTime() - now.getTime()) / 86_400_000;
  const perDay = followersPerDay(followerHistory);
  const weeksAhead = projected.length ? total(steady) / (perWeek * scale) : 0;
  const amount = (value: number) => formatCompact(value, locale);

  const readings = [
    { trend: false, name: t("Current pace"), value: total(steady) },
    ...(trending ? [{ trend: true, name: t("With the recent trend"), value: total(trending) }] : []),
  ];

  return (
    <section className="border-t border-border pt-4">
      <Bracket>{t("Projection")}</Bracket>
      <p className="mt-1 text-muted">
        {t("{metric} you will have if you keep the pace of the last {count} weeks.", {
          metric: t(METRIC_LABELS[metric]),
          count: pace.weeks,
        })}
      </p>

      <div className="mt-5 flex flex-wrap gap-x-10 gap-y-5">
        <div>
          <p id="projection-months" className="mb-2 text-xs uppercase text-muted">
            {t("Months ahead")}
          </p>
          <div role="group" aria-labelledby="projection-months" className="flex gap-1.5">
            {MONTH_OPTIONS.map((option) => (
              <Chip key={option} active={months === option} onClick={() => setMonths(option)}>
                <span className="min-w-6 text-center">{option}</span>
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p id="projection-profiles" className="mb-2 text-xs uppercase text-muted">
            {t("Profiles")}
          </p>
          <div role="group" aria-labelledby="projection-profiles" className="flex items-center gap-1.5">
            <button
              type="button"
              className="chip w-11 justify-center text-base disabled:opacity-40"
              aria-label={t("One profile less")}
              disabled={profiles <= 1}
              onClick={() => setWanted(profiles - 1)}
            >
              -
            </button>
            <output className="figure w-12 text-center text-2xl">{profiles}</output>
            <button
              type="button"
              className="chip w-11 justify-center text-base disabled:opacity-40"
              aria-label={t("One profile more")}
              disabled={profiles >= MAX_PROFILES}
              onClick={() => setWanted(profiles + 1)}
            >
              +
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <div className="min-w-0">
          <div className={`grid gap-x-5 ${trending ? "grid-cols-2" : ""}`}>
            {readings.map((reading) => {
              const active = readings.length === 1 || reading.trend === useTrend;
              return (
                <button
                  key={reading.name}
                  type="button"
                  aria-pressed={active}
                  disabled={readings.length === 1}
                  onClick={() => setUseTrend(reading.trend)}
                  className={`border-t pt-3 text-left ${
                    active ? "border-accent" : "border-border hover:border-primary"
                  }`}
                >
                  <span className={`block text-xs ${active ? "text-accent" : "text-muted"}`}>
                    {active ? `[${reading.name}]` : reading.name}
                  </span>
                  <span className="figure mt-2 block text-5xl">{amount(reading.value)}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-foreground" aria-live="polite">
            {t(METRIC_LABELS[metric])}, {period}.{" "}
            {useTrend && trend
              ? t(trend.slope > 0 ? "The last weeks have been going up. This assumes the climb slows down over time." : "The last weeks have been going down. This assumes the fall slows down over time.")
              : margin > 0 &&
                t("Most likely between {low} and {high}, given how much your weeks vary.", {
                  low: around(-margin),
                  high: around(margin),
                })}
            {!trend && ` ${t("The weeks go up and down too much to show a trend.")}`}
          </p>

          <p className="mt-6 flex flex-wrap items-baseline gap-x-3">
            <span className="text-white">
              {monthName(bars[at].start, "long")} {bars[at].start.getFullYear()}
            </span>
            <span className="text-white">{amount(bars[at].value)}</span>
            <span className="text-xs text-muted">
              {bars[at].future
                ? t("projection")
                : at === past.length - 1
                  ? t("so far this month")
                  : t("already happened")}
            </span>
          </p>
          <ul className="mt-3 flex h-[180px] items-end gap-1 border-b border-border-hover">
            {bars.map((bar, index) => (
              <li key={bar.start.toISOString()} className="h-full min-w-0 flex-1">
                <button
                  type="button"
                  aria-pressed={index === at}
                  aria-label={`${monthName(bar.start, "long")} ${bar.start.getFullYear()}: ${amount(bar.value)}, ${
                    bar.future ? t("projection") : t("already happened")
                  }`}
                  onClick={() => setPicked(index)}
                  onPointerEnter={(event) => event.pointerType === "mouse" && setPicked(index)}
                  className="flex h-full w-full items-end"
                >
                  <span
                    className={`block w-full transition-[height] duration-300 ${
                      bar.future
                        ? `projection-bar border border-b-0 ${index === at ? "border-white" : "border-accent"}`
                        : index === at
                          ? "bg-white"
                          : "bg-accent"
                    }`}
                    style={{ height: `${Math.max((bar.value / max) * 100, 1.5)}%` }}
                  />
                </button>
              </li>
            ))}
          </ul>
          <div aria-hidden="true" className="mt-2 flex gap-1 text-xs text-muted">
            {bars.map((bar, index) => (
              <span key={bar.start.toISOString()} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
                {(bars.length - 1 - index) % labelStep === 0 && monthName(bar.start).replace(".", "")}
              </span>
            ))}
          </div>
          <p aria-hidden="true" className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 bg-accent" /> {t("already happened")}
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="projection-bar h-3 w-3 border border-accent" /> {t("projection")}
            </span>
          </p>
        </div>

        <div>
          <p className="mb-3 text-xs uppercase text-accent">{t("At the current pace")}</p>
          <dl className="space-y-3">
            <Leader label={t("Posts")} value={amount(pace.postsPerWeek * scale * weeksAhead)} />
            {METRICS.filter((name) => name !== metric && pace.perWeek[name] !== null).map((name) => (
              <Leader
                key={name}
                label={t(METRIC_LABELS[name])}
                value={amount((pace.perWeek[name] ?? 0) * scale * weeksAhead)}
              />
            ))}
            {followers !== null && perDay !== null && (
              <Leader
                label={t("Followers at the end")}
                value={amount(Math.max(0, followers + perDay * days * scale))}
              />
            )}
          </dl>
          <p className="mt-5 text-xs text-muted">
            {t("Profiles posting today: {count}. A new one counts as the average of these.", {
              count: pace.profiles,
            })}{" "}
            {t("This is an estimate: a post that goes viral or a break in posting changes the result.")}
          </p>
        </div>
      </div>
    </section>
  );
}
