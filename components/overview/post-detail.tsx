"use client";

import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { Bracket } from "@/components/nucleo/ui";
import PostThumb from "@/components/overview/post-thumb";
import { formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { engagementRate, METRICS, type Metric } from "@/lib/overview-insights";
import { METRIC_LABELS } from "@/components/overview/labels";

/** Everything about the post picked in the chart, with its position in each metric. */
export default function PostDetail({
  post,
  posts,
  metric,
}: {
  post: OverviewPost;
  posts: OverviewPost[];
  metric: Metric;
}) {
  const { t, locale } = useI18n();
  const engagement = engagementRate([post]);
  const rank = (name: Metric) =>
    1 + posts.filter((other) => (other[name] ?? -1) > (post[name] ?? -1)).length;

  return (
    <section aria-live="polite">
      <Bracket className="mb-4">{t("Selected post")}</Bracket>
      <div className="flex gap-4">
        <PostThumb src={post.thumbnailUrl} className="h-32 w-24 shrink-0" />
        <div className="min-w-0">
          <p className="line-clamp-3 text-white [overflow-wrap:anywhere]">
            {post.caption || t("{type} post", { type: post.mediaType })}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {new Date(post.timestamp).toLocaleString(locale, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
          <p className="truncate text-xs text-muted">@{post.username}</p>
          {post.permalink && (
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 uppercase text-accent hover:text-accent-hover"
            >
              {t("Open on Instagram")} <span aria-hidden="true">-&gt;</span>
            </a>
          )}
        </div>
      </div>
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
              {post[name] === null ? "—" : post[name].toLocaleString(locale)}
            </dd>
            <dd className="text-right text-xs text-muted">
              {post[name] === null
                ? ""
                : t("{rank} of {total}", { rank: rank(name), total: posts.length })}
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
    </section>
  );
}
