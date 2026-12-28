"use client";

import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { Bracket } from "@/components/nucleo/ui";
import { METRIC_LABELS } from "@/components/overview/labels";
import PostThumb from "@/components/overview/post-thumb";
import { useI18n } from "@/lib/i18n/provider";
import { isXPost, METRICS, type Metric } from "@/lib/overview-insights";
import { useState } from "react";

const TOP = 5;
const PAGE = 20;

/** Posts from best to worst in the chosen metric, five at first. */
export default function PostsRanking({
  posts,
  metric,
  onMetricChange,
  showAccount,
}: {
  posts: OverviewPost[];
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
  showAccount: boolean;
}) {
  const { t, locale } = useI18n();
  const [shown, setShown] = useState(TOP);
  const sorted = [...posts].sort((a, b) => (b[metric] ?? -1) - (a[metric] ?? -1));
  const max = Math.max(sorted[0]?.[metric] ?? 0, 1);
  const number = (value: number | null) => (value === null ? "—" : value.toLocaleString(locale));

  return (
    <section className="border-t border-border pt-4">
      <Bracket>{t("Best posts by {metric}", { metric: t(METRIC_LABELS[metric]) })}</Bracket>
      <table className="mt-4 w-full">
        <thead className="sr-only lg:not-sr-only">
          <tr className="text-left text-xs text-muted">
            <th className="w-14 py-2 font-normal">#</th>
            <th className="py-2 font-normal">{t("Post")}</th>
            {METRICS.map((name) => (
              <th
                key={name}
                aria-sort={name === metric ? "descending" : undefined}
                className="hidden w-[9.5%] py-0 text-right font-normal lg:table-cell"
              >
                <button
                  type="button"
                  onClick={() => onMetricChange(name)}
                  className={`min-h-11 ${name === metric ? "text-accent" : "hover:text-white"}`}
                >
                  {t(METRIC_LABELS[name])}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map((post, index) => (
            <tr key={post.id} className="border-t border-border align-top">
              <td className="w-12 py-3.5 lg:w-14">
                <span className={`figure text-3xl ${index === 0 ? "text-accent" : ""}`}>{index + 1}</span>
              </td>
              <td className="max-w-0 py-3.5 lg:pr-6">
                <div className="flex gap-3.5">
                  <PostThumb
                    src={post.thumbnailUrl}
                    mark={isXPost(post) ? "X" : undefined}
                    className="h-16 w-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    {post.permalink ? (
                      <a
                        href={post.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate text-white hover:text-accent"
                      >
                        {post.caption || t("{type} post", { type: post.mediaType })}
                      </a>
                    ) : (
                      <span className="block truncate text-white">
                        {post.caption || t("{type} post", { type: post.mediaType })}
                      </span>
                    )}
                    <span className="block truncate text-xs text-muted">
                      {new Date(post.timestamp).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                      {showAccount && ` · @${post.username}`}
                    </span>
                    <span className="mt-1.5 flex items-center gap-3">
                      <span className="h-[7px] flex-1">
                        <span
                          className={`dots reveal block h-[7px] min-w-[7px] ${index === 0 ? "bg-accent" : "bg-zinc-500"}`}
                          style={{ width: `${((post[metric] ?? 0) / max) * 100}%` }}
                        />
                      </span>
                      <span className="text-white lg:hidden">{number(post[metric])}</span>
                    </span>
                  </div>
                </div>
              </td>
              {METRICS.map((name) => (
                <td
                  key={name}
                  className={`hidden py-3.5 text-right lg:table-cell ${name === metric ? "text-white" : "text-muted"}`}
                >
                  {number(post[name])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {posts.length > TOP && (
        <div className="border-t border-border pt-4">
          {shown < posts.length ? (
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn">
              {t("Show")} {Math.min(PAGE, posts.length - shown)} {t("more")}
            </button>
          ) : (
            <button type="button" onClick={() => setShown(TOP)} className="btn">
              {t("Show only the top {count}", { count: TOP })}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
