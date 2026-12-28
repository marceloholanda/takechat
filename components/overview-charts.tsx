"use client";

/**
 * Overview charts
 *
 * One metric is chosen at the top and the weekly chart, the selected week and
 * the ranking all follow it. The chart and the projection use the last months;
 * everything else is drawn from the range of posts chosen for the page.
 */

import type { FollowerChartPoint } from "@/components/follower-chart";
import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { Bracket } from "@/components/nucleo/ui";
import ColumnChart from "@/components/overview/column-chart";
import { BestTimes, GroupBars, InteractionDots } from "@/components/overview/insight-blocks";
import { formatLabel, METRIC_LABELS } from "@/components/overview/labels";
import PostsRanking from "@/components/overview/posts-ranking";
import Projection from "@/components/overview/projection";
import type { OverviewHistory } from "@/components/overview/use-history";
import WeekDetail from "@/components/overview/week-detail";
import { formatCompact, formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import {
  comparableMetric,
  groupPosts,
  METRICS,
  recentChange,
  weeklyTotals,
  type Metric,
} from "@/lib/overview-insights";
import { useState, type ReactNode } from "react";

// Months closer than this many columns would print over each other.
const MIN_TICK_DISTANCE = 3;

interface OverviewChartsProps {
  posts: OverviewPost[];
  totals: Record<Metric, number>;
  /** Posts of the last months, for the weekly chart. */
  history: OverviewHistory;
  /** True when the posts come from more than one account. */
  manyAccounts: boolean;
  followers: number | null;
  followerHistory: FollowerChartPoint[];
  /** Follower chart, placed between the insights and the ranking. */
  children: ReactNode;
}

export default function OverviewCharts({
  posts,
  totals,
  history,
  manyAccounts,
  followers,
  followerHistory,
  children,
}: OverviewChartsProps) {
  const { t, locale } = useI18n();
  // Starts on a number that every account reports: X has views but no reach.
  const [metric, setMetric] = useState<Metric>(() => {
    if (comparableMetric(posts) === "reach") return "reach";
    return posts.some((post) => post.views !== null) ? "views" : "likes";
  });
  const [picked, setPicked] = useState<number | null>(null);
  const [now] = useState(() => new Date());

  if (posts.length === 0) {
    return (
      <>
        <p className="border-t border-border pt-6 text-muted">{t("No posts found")}</p>
        {children}
      </>
    );
  }

  // The posts already on the page fill the chart while the older ones arrive.
  const known = new Map([...posts, ...history.posts].map((post) => [post.id, post]));
  const weeks = weeklyTotals([...known.values()], now);
  const values = weeks.map((week) => week.totals[metric] ?? 0);
  // The best week keeps changing while posts arrive, so it waits for the end.
  const selected =
    picked ?? (history.loading ? weeks.length - 1 : values.indexOf(Math.max(...values)));
  const week = weeks[selected];
  const total = week.totals[metric];

  const dates = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const range = (index: number) => dates.formatRange(weeks[index].start, weeks[index].end);
  const months = weeks
    .map(({ start }, index) => ({ index, start }))
    .filter(
      ({ index, start }) =>
        index === 0 || start.getMonth() !== weeks[index - 1].start.getMonth()
    );
  const ticks = months
    .filter(({ index }, i) => i > 0 || months[1].index - index >= MIN_TICK_DISTANCE)
    .map(({ index, start }) => ({
      index,
      text: start.toLocaleDateString(locale, { month: "short" }),
    }));

  const usesReach = comparableMetric(posts) === "reach";
  const formats = groupPosts(posts, (item) => item.mediaType);
  const accounts = groupPosts(posts, (item) => item.username);

  return (
    <div className="space-y-12">
      <div>
        {/* The totals are also the metric switch. */}
        <div role="group" aria-label={t("Metric")} className="grid grid-cols-2 gap-x-5 sm:grid-cols-3 lg:grid-cols-6">
          {METRICS.map((name) => {
            const change = recentChange(posts, name);
            const active = name === metric;
            const missing = posts.every((item) => item[name] === null);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                disabled={missing}
                onClick={() => setMetric(name)}
                className={`border-t pb-6 pt-3 text-left transition-colors ${
                  active
                    ? "border-accent shadow-[inset_0_1px_0_var(--color-accent)]"
                    : "border-border hover:border-primary"
                } disabled:opacity-50`}
              >
                <span className={`block truncate text-xs ${active ? "text-accent" : "text-muted"}`}>
                  {active ? `[${t(METRIC_LABELS[name])}]` : t(METRIC_LABELS[name])}
                </span>
                <span className="figure mt-2 block text-4xl">
                  {missing ? "—" : formatCompact(totals[name], locale)}
                </span>
                {change !== null && !missing && (
                  <span className={`mt-1.5 block text-xs ${change >= 0 ? "text-success" : "text-error"}`}>
                    {change >= 0 ? "+" : ""}
                    {formatPercent(change, locale)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">
          {t("Tap a number to change the chart.")}
          {METRICS.some((name) => recentChange(posts, name) !== null) &&
            ` ${t("Percentages compare the average of the newer half of these posts with the older half.")}`}
        </p>
      </div>

      <div className="grid gap-10 border-t border-border pt-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <section className="min-w-0">
          <Bracket>{t("{metric} per week", { metric: t(METRIC_LABELS[metric]) })}</Bracket>
          <p className="mt-1 text-muted">
            {t("Last 6 months. Each column adds up the posts published in one week. Tap or drag to see each one.")}
          </p>
          {history.loading && (
            <p className="mt-1 text-accent">
              {t("Loading older posts: {count} so far", { count: known.size })}
              <span aria-hidden="true" className="dots-loading ml-3 inline-block h-[7px] w-10" />
            </p>
          )}
          {history.failed.length > 0 && (
            <p className="mt-1 text-error">
              {t("Some accounts could not be loaded; totals are incomplete.")}{" "}
              {history.failed.map((name) => `@${name}`).join(", ")}
            </p>
          )}
          <ColumnChart
            title={t("{metric} per week", { metric: t(METRIC_LABELS[metric]) })}
            values={values}
            names={weeks.map((_, index) => range(index))}
            selected={selected}
            onSelect={setPicked}
            label={total === null ? "—" : total.toLocaleString(locale)}
            ticks={ticks}
          />
        </section>
        <WeekDetail week={week} weeks={weeks} range={range(selected)} metric={metric} />
      </div>

      <Projection
        posts={[...known.values()]}
        loading={history.loading}
        followers={followers}
        followerHistory={followerHistory}
      />

      <PostsRanking
        posts={posts}
        metric={metric}
        onMetricChange={setMetric}
        showAccount={manyAccounts}
      />

      <div className="grid gap-12 lg:grid-cols-2 lg:gap-14">
        <div className="space-y-12">
          <BestTimes posts={posts} />
          <InteractionDots
            items={(["likes", "comments", "saved", "shares"] as const)
              .filter((name) => posts.some((item) => item[name] !== null))
              .map((name) => ({ name: t(METRIC_LABELS[name]), value: totals[name] }))}
          />
        </div>
        <div className="space-y-12">
          {manyAccounts && accounts.length > 1 && (
            <GroupBars
              title={t("By account")}
              groups={accounts}
              nameOf={(key) => `@${key}`}
              usesReach={usesReach}
            />
          )}
          {formats.length > 1 && (
            <GroupBars
              title={t("By format")}
              groups={formats}
              nameOf={(key) => {
                const name = formatLabel(key);
                return name ? t(name) : key;
              }}
              usesReach={usesReach}
            />
          )}
        </div>
      </div>

      {children}
    </div>
  );
}
