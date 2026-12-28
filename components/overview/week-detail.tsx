"use client";

import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { Bracket } from "@/components/nucleo/ui";
import { isXPost, METRIC_LABELS } from "@/components/overview/labels";
import PostThumb from "@/components/overview/post-thumb";
import { formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { engagementRate, METRICS, type Metric, type Week } from "@/lib/overview-insights";

/** The week picked in the chart: its sums, their place among the other weeks and its best post. */
export default function WeekDetail({
  week,
  weeks,
  range,
  metric,
}: {
  week: Week<OverviewPost>;
  weeks: Week<OverviewPost>[];
  /** Dates of the week, already written out. */
  range: string;
  metric: Metric;
}) {
  const { t, locale } = useI18n();
  const engagement = engagementRate(week.posts);
  const active = weeks.filter((other) => other.posts.length > 0);
  const rank = (name: Metric) =>
    1 +
    active.filter((other) => (other.totals[name] ?? -1) > (week.totals[name] ?? -1)).length;
  const best = week.posts.reduce<OverviewPost | null>(
    (top, post) => (!top || (post[metric] ?? -1) > (top[metric] ?? -1) ? post : top),
    null
  );

  return (
    <section aria-live="polite" className="min-w-0">
      <Bracket className="mb-3">{t("Selected week")}</Bracket>
      <p className="text-xl text-white">{range}</p>
      <p className="mt-1 text-xs text-muted">
        {week.posts.length === 0
          ? t("No posts found")
          : t(week.posts.length === 1 ? "{count} post" : "{count} posts", {
              count: week.posts.length,
            })}
        {week === weeks[weeks.length - 1] && ` · ${t("This week, so far")}`}
      </p>
      {best && (
        <>
          <dl className="mt-4">
            {METRICS.map((name) => (
              <div
                key={name}
                className={`grid grid-cols-[1fr_auto_5.5rem] items-baseline gap-3 border-t border-border py-2 ${
                  name === metric ? "text-accent" : ""
                }`}
              >
                <dt className="truncate uppercase">{t(METRIC_LABELS[name])}</dt>
                <dd className={name === metric ? "" : "text-white"}>
                  {week.totals[name] === null ? "—" : week.totals[name].toLocaleString(locale)}
                </dd>
                <dd className="text-right text-xs text-muted">
                  {week.totals[name] === null
                    ? ""
                    : t("{rank} of {total}", { rank: rank(name), total: active.length })}
                </dd>
              </div>
            ))}
            {engagement !== null && (
              <div className="grid grid-cols-[1fr_auto_5.5rem] items-baseline gap-3 border-t border-border py-2">
                <dt className="uppercase">{t("Engagement")}</dt>
                <dd className="text-white">{formatPercent(engagement, locale)}</dd>
              </div>
            )}
          </dl>
          <div className="flex gap-4 border-t border-border pt-4">
            <PostThumb
              src={best.thumbnailUrl}
              mark={isXPost(best) ? "X" : undefined}
              className="h-32 w-24 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs uppercase text-accent">{t("Best post of the week")}</p>
              <p className="mt-1.5 line-clamp-2 text-white [overflow-wrap:anywhere]">
                {best.caption || t("{type} post", { type: best.mediaType })}
              </p>
              <p className="mt-1.5 truncate text-xs text-muted">
                @{best.username}
                {best[metric] !== null &&
                  ` · ${best[metric].toLocaleString(locale)} ${t(METRIC_LABELS[metric]).toLocaleLowerCase(locale)}`}
              </p>
              {best.permalink && (
                <a
                  href={best.permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 uppercase text-accent hover:text-accent-hover"
                >
                  {t(isXPost(best) ? "Open on X" : "Open on Instagram")} <span aria-hidden="true">-&gt;</span>
                </a>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
