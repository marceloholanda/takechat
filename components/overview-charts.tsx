"use client";

/**
 * Overview charts
 *
 * Everything drawn from the posts already loaded for the Overview page. One
 * metric is chosen at the top and the chart, the selected post and the ranking
 * all follow it.
 */

import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { Bracket } from "@/components/nucleo/ui";
import ColumnChart from "@/components/overview/column-chart";
import { BestTimes, GroupBars, InteractionDots } from "@/components/overview/insight-blocks";
import { formatLabel, METRIC_LABELS } from "@/components/overview/labels";
import PostDetail from "@/components/overview/post-detail";
import PostsRanking from "@/components/overview/posts-ranking";
import { formatCompact, formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { groupPosts, METRICS, recentChange, type Metric } from "@/lib/overview-insights";
import { useState, useSyncExternalStore, type ReactNode } from "react";

// Columns that stay wide enough to hit with a finger, and with a mouse.
const COLUMNS_ON_PHONE = 24;
const COLUMNS_ON_DESKTOP = 50;
const WIDE = "(min-width: 768px)";

function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

interface OverviewChartsProps {
  posts: OverviewPost[];
  totals: Record<Metric, number>;
  insightsAvailable: boolean;
  /** True when the posts come from more than one account. */
  manyAccounts: boolean;
  /** Follower chart, placed between the insights and the ranking. */
  children: ReactNode;
}

export default function OverviewCharts({
  posts,
  totals,
  insightsAvailable,
  manyAccounts,
  children,
}: OverviewChartsProps) {
  const { t, locale } = useI18n();
  const [metric, setMetric] = useState<Metric>(insightsAvailable ? "reach" : "likes");
  const [picked, setPicked] = useState<string | null>(null);
  const wide = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(WIDE).matches,
    () => true
  );

  if (posts.length === 0) {
    return (
      <>
        <p className="border-t border-border pt-6 text-muted">{t("No posts found")}</p>
        {children}
      </>
    );
  }

  // Oldest first, so the columns read as a timeline.
  const timeline = [...posts]
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .slice(-(wide ? COLUMNS_ON_DESKTOP : COLUMNS_ON_PHONE));
  const values = timeline.map((post) => post[metric] ?? 0);
  const best = values.indexOf(Math.max(...values));
  const found = timeline.findIndex((post) => post.id === picked);
  const selected = found === -1 ? best : found;
  const post = timeline[selected];
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });

  const usesReach = posts.some((item) => item.reach !== null);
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
          <Bracket>{t("{metric} per post", { metric: t(METRIC_LABELS[metric]) })}</Bracket>
          <p className="mt-1 text-muted">
            {timeline.length < posts.length
              ? t("The {count} most recent posts. Tap or drag to see each one.", { count: timeline.length })
              : t("Tap or drag to see each post.")}
          </p>
          <ColumnChart
            // A new set of posts is a new drawing.
            key={`${timeline.length}-${timeline[0].id}`}
            title={t("{metric} per post", { metric: t(METRIC_LABELS[metric]) })}
            values={values}
            names={timeline.map((item) => `${day(item.timestamp)}, ${item.caption ?? item.mediaType}`)}
            selected={selected}
            onSelect={(index) => setPicked(timeline[index].id)}
            label={post[metric] === null ? "—" : post[metric].toLocaleString(locale)}
          />
          <div aria-hidden="true" className="flex justify-between text-xs text-muted">
            <span>{day(timeline[0].timestamp)}</span>
            <span>{day(timeline[timeline.length - 1].timestamp)}</span>
          </div>
        </section>
        <PostDetail post={post} posts={posts} metric={metric} />
      </div>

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
