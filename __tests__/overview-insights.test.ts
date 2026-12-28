import { describe, expect, it } from "vitest";
import {
  bestSlots,
  engagementRate,
  groupPosts,
  hundredDots,
  recentChange,
  timeSlots,
  type InsightPost,
} from "../lib/overview-insights";

const post = (day: number, data: Partial<InsightPost> = {}): InsightPost => ({
  mediaType: "REELS",
  // Built from local parts, because the slots follow the reader's time zone.
  timestamp: new Date(2026, 11, day, 19, 30).toISOString(),
  username: "conta",
  views: 0,
  reach: 100,
  likes: 0,
  comments: 0,
  saved: 0,
  shares: 0,
  ...data,
});

describe("overview insights", () => {
  it("compares the newer half of the posts with the older half", () => {
    const posts = [1, 2, 3].map((d) => post(d, { reach: 100 }));
    const newer = [10, 11, 12].map((d) => post(d, { reach: 150 }));
    expect(recentChange([...newer, ...posts], "reach")).toBeCloseTo(0.5);
    // The order they arrive in must not matter.
    expect(recentChange([...posts, ...newer], "reach")).toBeCloseTo(0.5);
  });

  it("compares X and Instagram each with itself", () => {
    // Both grew 50%. In one list, the newer half would be only the small X posts.
    const grown = (type: string, days: number[], base: number) =>
      days.map((d, i) => post(d, { mediaType: type, username: type, views: i < 3 ? base : base * 1.5 }));
    const posts = [
      ...grown("REELS", [1, 2, 3, 4, 5, 6], 10_000),
      ...grown("X_MEDIA", [15, 16, 17, 18, 19, 20], 100),
    ];
    expect(recentChange(posts, "views")).toBeCloseTo(0.5);
    // Too few posts on one of them do not count.
    expect(recentChange(posts.slice(0, 8), "views")).toBeCloseTo(0.5);
  });

  it("does not compare too few posts, missing metrics or a zero base", () => {
    expect(recentChange([1, 2, 3, 4].map((d) => post(d)), "reach")).toBeNull();
    const noViews = [1, 2, 3, 4, 5, 6].map((d) => post(d, { views: null }));
    expect(recentChange(noViews, "views")).toBeNull();
    const zero = [1, 2, 3].map((d) => post(d, { likes: 0 }));
    const some = [4, 5, 6].map((d) => post(d, { likes: 9 }));
    expect(recentChange([...zero, ...some], "likes")).toBeNull();
  });

  it("leaves posts without reach out of the engagement rate", () => {
    expect(
      engagementRate([
        post(1, { reach: 200, likes: 10, comments: 5, saved: 3, shares: 2 }),
        post(2, { reach: null, likes: 999 }),
      ])
    ).toBeCloseTo(0.1);
    expect(engagementRate([post(1, { reach: null })])).toBeNull();
  });

  it("groups posts by weekday and time, and needs two posts to call a time good", () => {
    // 2 and 9 December 2026 are Wednesdays; the 5th is a Saturday.
    const { metric, slots } = timeSlots([
      post(2, { reach: 300 }),
      post(9, { reach: 500 }),
      post(5, { reach: 9000 }),
    ]);
    expect(metric).toBe("reach");
    expect(slots).toContainEqual({ weekday: 2, slot: 4, posts: 2, average: 400 });
    expect(bestSlots(slots)).toEqual([{ weekday: 2, slot: 4, posts: 2, average: 400 }]);
  });

  it("falls back to interactions when there is no reach", () => {
    const { metric, slots } = timeSlots([post(2, { reach: null, likes: 7, comments: 3 })]);
    expect(metric).toBe("interactions");
    expect(slots[0].average).toBe(10);
  });

  it("ranks groups by their average, not by how many posts they have", () => {
    const groups = groupPosts(
      [
        post(1, { username: "a", reach: 100 }),
        post(2, { username: "a", reach: 100 }),
        post(3, { username: "b", reach: 500, likes: 50 }),
      ],
      (p) => p.username
    );
    expect(groups.map((g) => [g.key, g.posts, g.average])).toEqual([
      ["b", 1, 500],
      ["a", 2, 100],
    ]);
    expect(groups[0].engagement).toBeCloseTo(0.1);
  });

  it("always spreads exactly 100 dots", () => {
    for (const values of [[1, 1, 1], [997, 2, 1, 0], [3, 3, 3, 3, 3, 3, 3]]) {
      expect(hundredDots(values).reduce((a, b) => a + b, 0)).toBe(100);
    }
    expect(hundredDots([0, 0])).toEqual([0, 0]);
  });
});
