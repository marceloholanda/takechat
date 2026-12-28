import { describe, expect, it } from "vitest";
import type { InsightPost } from "@/lib/overview-insights";
import {
  currentPace,
  followersPerDay,
  paceMargin,
  pastMonths,
  projectMonths,
  recentTrend,
} from "@/lib/projection";

// Monday, 28 December 2026: the last full week ended yesterday.
const now = new Date(2026, 11, 28, 10, 34);
/** One post on the Wednesday of a week, counted back from the current one. */
const post = (weeksAgo: number, views: number | null, username = "one"): InsightPost => ({
  mediaType: "REELS",
  timestamp: new Date(2026, 11, 30 - weeksAgo * 7, 12).toISOString(),
  username,
  views,
  reach: null,
  likes: 1,
  comments: 0,
  saved: null,
  shares: null,
});
const weeks = (values: number[], username?: string) =>
  values.map((views, index) => post(values.length - index, views, username));
const steady = weeks(Array(12).fill(700));

describe("current pace", () => {
  it("averages the last eight full weeks and leaves the current one out", () => {
    const posts = [...weeks([9999, 9999, ...Array(8).fill(700)]), post(0, 50_000)];
    expect(currentPace(posts, now)).toMatchObject({
      profiles: 1, weeks: 8, postsPerWeek: 1, perWeek: { views: 700, likes: 1, reach: null },
    });
  });

  it("counts a recent account only from its first post", () => {
    const pace = currentPace([...steady, ...weeks([300, 500], "two")], now);
    expect(pace).toMatchObject({ profiles: 2, postsPerWeek: 2, perWeek: { views: 1100 } });
  });

  it("leaves out accounts that stopped, but not a quiet week", () => {
    const stopped = [post(20, 100, "old"), post(19, 100, "old")];
    expect(currentPace([...steady, ...stopped], now)?.profiles).toBe(1);
    expect(currentPace([post(4, 400), post(1, 400)], now)?.perWeek.views).toBe(200);
  });

  it("needs two full weeks", () => {
    expect(currentPace([post(0, 10), post(1, 10)], now)).toBeNull();
    expect(currentPace([], now)).toBeNull();
  });
});

describe("trend", () => {
  it("finds a steady climb and a steady fall", () => {
    const climb = recentTrend(weeks(Array.from({ length: 12 }, (_, i) => 100 + i * 10)), "views", now);
    expect(climb?.slope).toBeCloseTo(10);
    expect(climb?.level).toBeCloseTo(210);
    const fall = recentTrend(weeks(Array.from({ length: 12 }, (_, i) => 900 - i * 50)), "views", now);
    expect(fall?.slope).toBeCloseTo(-50);
  });

  it("stays quiet when weeks are flat, noisy or few", () => {
    expect(recentTrend(steady, "views", now)).toBeNull();
    expect(recentTrend(weeks([500, 90, 700, 40, 900, 60, 300, 800, 50, 600, 100, 700]), "views", now)).toBeNull();
    expect(recentTrend(weeks([1, 2, 3, 4]), "views", now)).toBeNull();
  });

  it("does not take one viral week for a trend", () => {
    expect(recentTrend(weeks([...Array(11).fill(700), 9000]), "views", now)).toBeNull();
  });
});

describe("next months", () => {
  it("covers whole calendar months from the next one, across the year", () => {
    const months = projectMonths({ perWeek: 700, months: 3, scale: 1, now });
    expect(months.map(({ start }) => [start.getFullYear(), start.getMonth()])).toEqual([
      [2027, 0], [2027, 1], [2027, 2],
    ]);
    expect(months.map(({ value }) => Math.round(value))).toEqual([3100, 2800, 3100]);
  });

  it("grows with the number of profiles", () => {
    const [month] = projectMonths({ perWeek: 700, months: 1, scale: 6 / 4, now });
    expect(month.value).toBeCloseTo(3100 * 1.5);
  });

  it("lets the trend fade instead of growing forever", () => {
    const trend = { level: 700, slope: 70 };
    const months = projectMonths({ perWeek: 700, trend, months: 24, scale: 1, now });
    const perWeekOf = (index: number) => {
      const { start, value } = months[index];
      return (value / new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()) * 7;
    };
    expect(perWeekOf(1) - perWeekOf(0)).toBeGreaterThan(perWeekOf(5) - perWeekOf(4));
    expect(perWeekOf(23)).toBeLessThan(700 + 70 * 12);
    expect(perWeekOf(23)).toBeGreaterThan(700 + 70 * 11);
  });

  it("follows the trend and never goes below zero", () => {
    const up = projectMonths({ perWeek: 700, trend: { level: 700, slope: 70 }, months: 2, scale: 1, now });
    expect(up[0].value).toBeGreaterThan(3100);
    expect(up[1].value / 28).toBeGreaterThan(up[0].value / 31);
    const down = projectMonths({ perWeek: 700, trend: { level: 700, slope: -300 }, months: 3, scale: 1, now });
    expect(down[2].value).toBe(0);
    expect(down.every(({ value }) => value >= 0)).toBe(true);
  });
});

describe("what already happened", () => {
  it("adds up calendar months and drops the one seen only in part", () => {
    const months = pastMonths(weeks(Array(26).fill(100)), "views", now);
    expect(months[0].start).toEqual(new Date(2026, 7, 1));
    expect(months.at(-1)?.start).toEqual(new Date(2026, 11, 1));
    expect(months.at(-1)?.value).toBe(400);
  });

  it("measures how much the weeks vary", () => {
    expect(paceMargin(steady, "views", now)).toBe(0);
    expect(paceMargin(weeks([100, 900, 100, 900, 100, 900, 100, 900]), "views", now)).toBeGreaterThan(100);
  });

  it("reads the followers gained per day", () => {
    const days = Array.from({ length: 10 }, (_, i) => ({
      date: `2026-12-${String(i + 10)}`, followers: 1000 + i * 5,
    }));
    expect(followersPerDay(days)).toBe(5);
    expect(followersPerDay(days.slice(0, 3))).toBeNull();
  });
});
