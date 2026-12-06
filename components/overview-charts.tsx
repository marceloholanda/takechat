"use client";

/**
 * Overview charts
 *
 * Visual summary of the posts already loaded for the Overview page. They take
 * their data from the same response as the tiles and the table, so they follow
 * the same account and range selection.
 */

import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverviewPost } from "@/app/api/instagram/overview/route";

// Colors read against the light chart surface (#ffffff), matching the follower
// trend chart.
const ACCENT = "#f97316";
const MUTED = "#71717a";
const GRID_COLOR = "#e4e4e7";
const AXIS_TEXT = "#71717a";
const PIE_COLORS = [ACCENT, "#fb923c", MUTED, "#d4d4d8"];
const TOP_POSTS = 5;
const CAPTION_LENGTH = 28;

interface OverviewChartsProps {
  posts: OverviewPost[];
  totals: {
    views: number;
    reach: number;
    likes: number;
    comments: number;
    saved: number;
    shares: number;
  };
  insightsAvailable: boolean;
}

function formatCompact(n: number, locale: Locale): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString(locale);
}

function formatDay(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
  });
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export default function OverviewCharts({
  posts,
  totals,
  insightsAvailable,
}: OverviewChartsProps) {
  const { t, locale } = useI18n();

  if (posts.length === 0) return null;

  // Oldest first, so the bars read as a timeline.
  const timeline = [...posts]
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .map((post) => ({
      label: formatDay(post.timestamp, locale),
      views: post.views ?? 0,
      reach: post.reach ?? 0,
    }));

  const topPosts = [...posts]
    .sort((a, b) => (b.reach ?? 0) - (a.reach ?? 0))
    .slice(0, TOP_POSTS)
    .map((post) => ({
      label: post.caption
        ? truncate(post.caption, CAPTION_LENGTH)
        : t("{type} post", { type: post.mediaType }),
      reach: post.reach ?? 0,
    }));

  const interactionMix = [
    { name: t("Likes"), value: totals.likes },
    { name: t("Comments"), value: totals.comments },
    { name: t("Saved"), value: totals.saved },
    { name: t("Shares"), value: totals.shares },
  ].filter((item) => item.value > 0);

  const formatTooltip = (value: unknown) => Number(value).toLocaleString(locale);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="panel rounded p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          {t("Views and reach per post")}
        </h2>
        <div className="mt-6 h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={timeline}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke={GRID_COLOR}
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="label"
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                stroke={GRID_COLOR}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                tickFormatter={(value) => formatCompact(Number(value), locale)}
                tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                stroke={GRID_COLOR}
                tickLine={false}
                width={52}
              />
              <Tooltip formatter={formatTooltip} />
              <Legend />
              <Bar
                dataKey="views"
                name={t("Views")}
                fill={ACCENT}
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="reach"
                name={t("Reach")}
                fill={MUTED}
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="panel rounded p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground">
            {t("Interaction mix")}
          </h2>
          {interactionMix.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted">
              {t("No interactions recorded yet")}
            </p>
          ) : (
            <div className="mt-4 h-56 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={interactionMix}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="55%"
                    outerRadius="80%"
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {interactionMix.map((item, index) => (
                      <Cell
                        key={item.name}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={formatTooltip} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="panel rounded p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground">
            {t("Top posts by reach")}
          </h2>
          {!insightsAvailable ? (
            <p className="py-12 text-center text-sm text-muted">
              {t("Reach unavailable for these posts.")}
            </p>
          ) : (
            <div className="mt-4 h-56 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topPosts}
                  layout="vertical"
                  margin={{ top: 4, right: 16, bottom: 0, left: 0 }}
                >
                  <CartesianGrid
                    horizontal={false}
                    stroke={GRID_COLOR}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    type="number"
                    tickFormatter={(value) =>
                      formatCompact(Number(value), locale)
                    }
                    tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                    stroke={GRID_COLOR}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={120}
                    tick={{ fill: AXIS_TEXT, fontSize: 12 }}
                    stroke={GRID_COLOR}
                    tickLine={false}
                  />
                  <Tooltip formatter={formatTooltip} />
                  <Bar
                    dataKey="reach"
                    name={t("Reach")}
                    fill={ACCENT}
                    radius={[0, 2, 2, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
