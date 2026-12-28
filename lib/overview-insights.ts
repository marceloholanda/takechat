/**
 * Overview insights
 *
 * What the Overview page works out from the posts it already loaded. Pure
 * functions: nothing here asks Instagram for more data.
 */

export const METRICS = [
  "reach",
  "views",
  "likes",
  "comments",
  "saved",
  "shares",
] as const;
export type Metric = (typeof METRICS)[number];

export interface InsightPost {
  mediaType: string;
  timestamp: string;
  username: string;
  views: number | null;
  reach: number | null;
  likes: number;
  comments: number;
  saved: number | null;
  shares: number | null;
}

export const HOURS_PER_SLOT = 4;
export const SLOTS_PER_DAY = 24 / HOURS_PER_SLOT;
// With fewer posts than this, a comparison says more about chance than about
// the content.
const MIN_POSTS_TO_COMPARE = 6;
const MIN_POSTS_PER_SLOT = 2;

export function interactions(post: InsightPost): number {
  return post.likes + post.comments + (post.saved ?? 0) + (post.shares ?? 0);
}

/** True for posts that came from X instead of Instagram. */
export const isXPost = (post: { mediaType: string }) => post.mediaType.startsWith("X_");

/**
 * Average of the newer half of the posts against the older half, as a ratio
 * (0.12 is 12% more). Null when there is not enough to compare. Posts without
 * the metric are left out instead of counting as zero.
 *
 * X and Instagram are compared each with itself and then added up. Together,
 * a week with more posts on one of them would look like a rise or a fall.
 */
export function recentChange(posts: InsightPost[], metric: Metric): number | null {
  const sorted = [...posts].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  let newer = 0;
  let older = 0;
  for (const fromX of [false, true]) {
    const values = sorted
      .filter((post) => isXPost(post) === fromX)
      .map((post) => post[metric])
      .filter((value): value is number => value !== null);
    if (values.length < MIN_POSTS_TO_COMPARE) continue;
    const half = Math.floor(values.length / 2);
    newer += values.slice(0, half).reduce((a, b) => a + b, 0);
    older += values.slice(-half).reduce((a, b) => a + b, 0);
  }
  return older > 0 ? newer / older - 1 : null;
}

/**
 * What to compare posts by. Reach, unless one of the accounts never reports it:
 * X does not, and a comparison needs the same number on every side.
 */
export function comparableMetric(posts: InsightPost[]): "reach" | "interactions" {
  const accounts = new Set(posts.map((post) => post.username));
  const reached = new Set(posts.filter((post) => post.reach !== null).map((post) => post.username));
  return reached.size > 0 && reached.size === accounts.size ? "reach" : "interactions";
}

/**
 * Interactions per person reached, only over posts that report reach. When none
 * does, as on X, interactions per view.
 */
export function engagementRate(posts: InsightPost[]): number | null {
  const base = posts.some((post) => post.reach !== null) ? "reach" : "views";
  let reached = 0;
  let engaged = 0;
  for (const post of posts) {
    const seen = post[base];
    if (seen === null) continue;
    reached += seen;
    engaged += interactions(post);
  }
  return reached > 0 ? engaged / reached : null;
}

export interface TimeSlot {
  /** 0 is Monday, 6 is Sunday. */
  weekday: number;
  /** Block of the day, HOURS_PER_SLOT hours long. */
  slot: number;
  posts: number;
  average: number;
}

/**
 * Average result by weekday and time of day, in the reader's time zone. Uses
 * reach, or interactions when some account does not report reach.
 */
export function timeSlots(posts: InsightPost[]): {
  metric: "reach" | "interactions";
  slots: TimeSlot[];
} {
  const metric = comparableMetric(posts);
  const sums = new Map<number, { posts: number; total: number }>();
  for (const post of posts) {
    const value = metric === "reach" ? post.reach : interactions(post);
    if (value === null) continue;
    const date = new Date(post.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const weekday = (date.getDay() + 6) % 7;
    const key = weekday * SLOTS_PER_DAY + Math.floor(date.getHours() / HOURS_PER_SLOT);
    const entry = sums.get(key) ?? { posts: 0, total: 0 };
    entry.posts += 1;
    entry.total += value;
    sums.set(key, entry);
  }
  return {
    metric,
    slots: [...sums].map(([key, entry]) => ({
      weekday: Math.floor(key / SLOTS_PER_DAY),
      slot: key % SLOTS_PER_DAY,
      posts: entry.posts,
      average: entry.total / entry.posts,
    })),
  };
}

/** Best times first. One lucky post is not a pattern, so it takes two. */
export function bestSlots(slots: TimeSlot[], limit = 3): TimeSlot[] {
  return slots
    .filter((slot) => slot.posts >= MIN_POSTS_PER_SLOT)
    .sort((a, b) => b.average - a.average)
    .slice(0, limit);
}

export interface PostGroup {
  key: string;
  posts: number;
  /** Average per post of what `comparableMetric` picked. */
  average: number;
  engagement: number | null;
}

export function groupPosts(
  posts: InsightPost[],
  keyOf: (post: InsightPost) => string
): PostGroup[] {
  const groups = new Map<string, InsightPost[]>();
  for (const post of posts) {
    const key = keyOf(post);
    groups.set(key, [...(groups.get(key) ?? []), post]);
  }
  const usesReach = comparableMetric(posts) === "reach";
  return [...groups]
    .map(([key, list]) => {
      const values = list
        .map((post) => (usesReach ? post.reach : interactions(post)))
        .filter((value): value is number => value !== null);
      return {
        key,
        posts: list.length,
        average: values.length
          ? values.reduce((a, b) => a + b, 0) / values.length
          : 0,
        engagement: engagementRate(list),
      };
    })
    .sort((a, b) => b.average - a.average);
}

/** Splits 100 dots by share, so that they always add up to exactly 100. */
export function hundredDots(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((value) => (value / total) * 100);
  const dots = exact.map(Math.floor);
  const missing = 100 - dots.reduce((a, b) => a + b, 0);
  exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, missing)
    .forEach(({ index }) => {
      dots[index] += 1;
    });
  return dots;
}

/** The history chart covers half a year, one column per week. */
export const HISTORY_WEEKS = 26;

export interface Week<T extends InsightPost> {
  /** Monday at midnight, in the reader's time zone. */
  start: Date;
  /** The Sunday that ends it. */
  end: Date;
  posts: T[];
  /** Sum over the week's posts, or null when none of them report the metric. */
  totals: Record<Metric, number | null>;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Adds posts up by the week they were published in, oldest week first. The last
 * one is the current week. Weeks without posts are kept, so time stays even.
 */
export function weeklyTotals<T extends InsightPost>(
  posts: T[],
  now: Date,
  count = HISTORY_WEEKS
): Week<T>[] {
  const monday = (date: Date) => addDays(date, -((date.getDay() + 6) % 7));
  const first = addDays(monday(now), -7 * (count - 1));
  const weeks: T[][] = Array.from({ length: count }, () => []);
  for (const post of posts) {
    const date = new Date(post.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    // Rounded, because a week with a clock change is not exactly 7 days long.
    const index = Math.round((monday(date).getTime() - first.getTime()) / (7 * 86_400_000));
    weeks[index]?.push(post);
  }
  return weeks.map((list, index) => ({
    start: addDays(first, index * 7),
    end: addDays(first, index * 7 + 6),
    posts: list,
    totals: Object.fromEntries(
      METRICS.map((metric) => {
        const values = list
          .map((post) => post[metric])
          .filter((value): value is number => value !== null);
        return [metric, values.length ? values.reduce((a, b) => a + b, 0) : null];
      })
    ) as Record<Metric, number | null>,
  }));
}
