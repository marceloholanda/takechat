/**
 * Projection
 *
 * Where the numbers go if posting continues as it is. Two readings of the same
 * weeks: the average pace, and the trend when there is a clear one. Pure
 * functions over the posts the Overview page already has.
 */

import {
  HISTORY_WEEKS,
  METRICS,
  weeklyTotals,
  type InsightPost,
  type Metric,
  type Week,
} from "@/lib/overview-insights";

/** Full weeks that make the current pace: recent, but not a single good week. */
export const PACE_WEEKS = 8;
const TREND_WEEKS = 12;
const MIN_PACE_WEEKS = 2;
const MIN_TREND_WEEKS = 8;
// How many standard errors away from flat a trend must be to be shown.
const CLEAR_TREND = 2;
// Growth rarely keeps its speed. Each week the trend loses a bit of strength, so
// that over time it adds at most as much change as was seen in TREND_WEEKS.
const TREND_STRENGTH = TREND_WEEKS / (TREND_WEEKS + 1);
// Covers about 80% of the cases around an average.
const LIKELY_RANGE = 1.28;
const DAY = 86_400_000;

export interface Pace {
  /** Accounts that posted in the period. */
  profiles: number;
  /** Full weeks behind the averages. */
  weeks: number;
  postsPerWeek: number;
  /** Average per week with every account together; null when never reported. */
  perWeek: Record<Metric, number | null>;
}

/** Weeks that already ended, oldest first. The current one is still filling up. */
function fullWeeks<T extends InsightPost>(posts: T[], now: Date): Week<T>[] {
  return weeklyTotals(posts, now, HISTORY_WEEKS).slice(0, -1);
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Average result of a week. Each account is averaged over the weeks since its
 * own first post, so a recent one is not diluted by weeks before it existed.
 */
export function currentPace(posts: InsightPost[], now: Date): Pace | null {
  const pace: Pace = {
    profiles: 0,
    weeks: 0,
    postsPerWeek: 0,
    perWeek: Object.fromEntries(METRICS.map((metric) => [metric, null])) as Pace["perWeek"],
  };
  for (const username of new Set(posts.map((post) => post.username))) {
    const weeks = fullWeeks(posts.filter((post) => post.username === username), now);
    const first = weeks.findIndex((week) => week.posts.length > 0);
    if (first === -1) continue;
    const recent = weeks.slice(Math.max(first, weeks.length - PACE_WEEKS));
    const count = sum(recent.map((week) => week.posts.length));
    if (count === 0) continue;
    pace.profiles++;
    pace.weeks = Math.max(pace.weeks, recent.length);
    pace.postsPerWeek += count / recent.length;
    for (const metric of METRICS) {
      const values = recent
        .map((week) => week.totals[metric])
        .filter((value): value is number => value !== null);
      if (values.length) {
        pace.perWeek[metric] = (pace.perWeek[metric] ?? 0) + sum(values) / recent.length;
      }
    }
  }
  return pace.weeks >= MIN_PACE_WEEKS ? pace : null;
}

/** How far the weekly average may be off, going by how much the weeks vary. */
export function paceMargin(posts: InsightPost[], metric: Metric, now: Date): number {
  const weeks = fullWeeks(posts, now);
  const first = weeks.findIndex((week) => week.posts.length > 0);
  if (first === -1) return 0;
  const values = weeks
    .slice(Math.max(first, weeks.length - PACE_WEEKS))
    .map((week) => week.totals[metric] ?? 0);
  if (values.length < 2) return 0;
  const mean = sum(values) / values.length;
  const variance = sum(values.map((value) => (value - mean) ** 2)) / (values.length - 1);
  return LIKELY_RANGE * Math.sqrt(variance / values.length);
}

export interface Trend {
  /** Result of the last full week, on the trend line. */
  level: number;
  /** Change from one week to the next. */
  slope: number;
}

/**
 * Straight line through the last weeks, or null when they go up and down too
 * much to tell a direction from chance.
 */
export function recentTrend(posts: InsightPost[], metric: Metric, now: Date): Trend | null {
  const weeks = fullWeeks(posts, now);
  const first = weeks.findIndex((week) => week.posts.length > 0);
  if (first === -1) return null;
  const values = weeks
    .slice(Math.max(first, weeks.length - TREND_WEEKS))
    .map((week) => week.totals[metric] ?? 0);
  const count = values.length;
  if (count < MIN_TREND_WEEKS) return null;

  const middle = (count - 1) / 2;
  const mean = sum(values) / count;
  const width = sum(values.map((_, i) => (i - middle) ** 2));
  const slope = sum(values.map((value, i) => (i - middle) * (value - mean))) / width;
  const errors = sum(values.map((value, i) => (value - mean - slope * (i - middle)) ** 2));
  const uncertainty = Math.sqrt(errors / (count - 2) / width);
  if (slope === 0 || Math.abs(slope) < CLEAR_TREND * uncertainty) return null;
  return { level: mean + slope * middle, slope };
}

export interface ProjectedMonth {
  start: Date;
  value: number;
}

/**
 * The next calendar months, starting with the one after `now`. With a trend the
 * weekly result keeps changing in that direction, slower and slower, and never
 * goes below zero.
 */
export function projectMonths({
  perWeek,
  trend,
  months,
  scale,
  now,
}: {
  perWeek: number;
  trend?: Trend | null;
  months: number;
  /** Wanted profiles over current ones. */
  scale: number;
  now: Date;
}): ProjectedMonth[] {
  // The middle of the last full week, which is where the trend line stands.
  const monday = now.getDate() - ((now.getDay() + 6) % 7);
  const anchor = new Date(now.getFullYear(), now.getMonth(), monday - 4).getTime();
  return Array.from({ length: months }, (_, index) => {
    const start = new Date(now.getFullYear(), now.getMonth() + 1 + index, 1);
    const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    if (!trend) return { start, value: (perWeek / 7) * days * scale };
    let value = 0;
    for (let day = 0; day < days; day++) {
      const week = (start.getTime() + day * DAY - anchor) / (7 * DAY);
      const change = trend.slope * TREND_WEEKS * (1 - TREND_STRENGTH ** week);
      value += Math.max(0, trend.level + change) / 7;
    }
    return { start, value: value * scale };
  });
}

/**
 * Real results by calendar month, up to the current one. Months the history
 * only covers in part are left out, except the current one.
 */
export function pastMonths(posts: InsightPost[], metric: Metric, now: Date): ProjectedMonth[] {
  const since = weeklyTotals(posts, now)[0].start;
  const months: ProjectedMonth[] = [];
  for (let back = 0; ; back++) {
    const start = new Date(now.getFullYear(), now.getMonth() - back, 1);
    if (back > 0 && start < since) break;
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const value = sum(
      posts
        .filter((post) => {
          const date = new Date(post.timestamp);
          return date >= start && date < end;
        })
        .map((post) => post[metric] ?? 0)
    );
    months.unshift({ start, value });
  }
  // Nothing before the first post says anything about the pace.
  const first = months.findIndex((month) => month.value > 0);
  return first === -1 ? [] : months.slice(first);
}

/** Followers won or lost per day over the recorded days, or null without them. */
export function followersPerDay(history: Array<{ date: string; followers: number }>): number | null {
  const recent = history.slice(-30);
  if (recent.length < 7) return null;
  const [first, last] = [recent[0], recent[recent.length - 1]];
  const days = (Date.parse(last.date) - Date.parse(first.date)) / DAY;
  return days > 0 ? (last.followers - first.followers) / days : null;
}
