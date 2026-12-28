import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst, fetchMock } = vi.hoisted(() => ({ findFirst: vi.fn(), fetchMock: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentWorkspaceId: vi.fn(async () => "workspace") }));
vi.mock("@/lib/db/client", () => ({ prisma: { instagramAccount: { findFirst } } }));
vi.mock("@/lib/instagram/provider", () => ({
  createInstagramContext: async () => ({ provider: "META", accessToken: "secret-token" }),
}));

import { GET } from "@/app/api/instagram/overview/history/route";
import { weeklyTotals, type InsightPost } from "@/lib/overview-insights";

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const media = (id: string, days: number, insights?: Record<string, number>) => ({
  id,
  media_type: "VIDEO",
  media_product_type: "REELS",
  timestamp: daysAgo(days),
  like_count: 3,
  comments_count: 1,
  ...(insights && {
    insights: {
      data: Object.entries(insights).map(([name, value]) => ({ name, values: [{ value }] })),
    },
  }),
});
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const next = {
  next: "https://graph.instagram.com/x?access_token=secret-token",
  cursors: { after: "CURSOR" },
};
const get = async (query: string) => {
  const response = await GET(
    new NextRequest(`https://example.com/api/instagram/overview/history?${query}`)
  );
  return { status: response.status, text: await response.clone().text(), body: await response.json() };
};
const fieldsOf = (call: number) => new URL(fetchMock.mock.calls[call][0]).searchParams.get("fields");

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  findFirst.mockResolvedValue({ id: "a", username: "one" });
});

describe("overview history", () => {
  it("reads a page of posts and their insights in one request", async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ data: [media("1", 2, { reach: 50, views: 90, saved: 0 })], paging: next })
    );
    const { body, text } = await get("instagramAccountId=a&after=PREVIOUS");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("after")).toBe("PREVIOUS");
    expect(fieldsOf(0)).toContain("insights.metric(reach,views,saved,shares)");
    expect(body.data.after).toBe("CURSOR");
    expect(body.data.posts[0]).toMatchObject({
      id: "1", username: "one", reach: 50, views: 90, saved: 0, shares: null, likes: 3,
    });
    expect(text).not.toContain("secret-token");
  });

  it("stops once the page goes past the period", async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ data: [media("new", 180, { reach: 1 }), media("old", 200, { reach: 1 })], paging: next })
    );
    const { body } = await get("instagramAccountId=a");
    expect(body.data.posts.map((post: { id: string }) => post.id)).toEqual(["new"]);
    expect(body.data.after).toBeNull();
  });

  it("goes post by post when Instagram refuses the page", async () => {
    fetchMock.mockImplementation(async (input: string) => {
      const url = new URL(input);
      if (url.searchParams.get("fields")?.includes("insights"))
        return reply({ error: { code: 100, message: "not valid for this media" } }, 400);
      if (url.pathname.endsWith("/2/insights"))
        return reply({ error: { code: 100, message: "too old" } }, 400);
      if (url.pathname.endsWith("/insights"))
        return reply({ data: [{ name: "reach", values: [{ value: 7 }] }] });
      return reply({ data: [media("1", 1), media("2", 2)], paging: next });
    });
    const { body } = await get("instagramAccountId=a");
    expect(body.data.posts.map((post: { reach: number | null }) => post.reach)).toEqual([7, null]);
    expect(body.data.after).toBe("CURSOR");
  });

  it("does not insist post after post without the insights permission", async () => {
    fetchMock.mockImplementation(async (input: string) =>
      input.includes("insights")
        ? reply({ error: { code: 10, message: "no permission" } }, 400)
        : reply({ data: Array.from({ length: 50 }, (_, i) => media(String(i), 1)) })
    );
    const { body } = await get("instagramAccountId=a");
    expect(body.data.posts).toHaveLength(50);
    expect(body.data.posts[0]).toMatchObject({ reach: null, likes: 3 });
    expect(fetchMock.mock.calls.length).toBeLessThan(20);
  });

  it("only reads accounts of the workspace", async () => {
    findFirst.mockResolvedValue(null);
    expect((await get("instagramAccountId=other")).status).toBe(404);
    expect(findFirst).toHaveBeenCalledWith({ where: { id: "other", workspaceId: "workspace" } });
    expect((await get("")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a rate limit instead of asking again", async () => {
    fetchMock.mockResolvedValue(reply({ error: { code: 4, message: "limit" } }, 400));
    expect((await get("instagramAccountId=a")).status).toBe(502);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("weekly totals", () => {
  const post = (date: Date, values: Partial<InsightPost> = {}): InsightPost => ({
    mediaType: "REELS", timestamp: date.toISOString(), username: "one",
    views: null, reach: null, likes: 1, comments: 0, saved: null, shares: null, ...values,
  });
  // Sunday, 27 December 2026, at night.
  const now = new Date(2026, 11, 27, 22, 33);

  it("runs Monday to Sunday, ends in the current week and keeps empty weeks", () => {
    const weeks = weeklyTotals(
      [
        post(new Date(2026, 11, 27, 22, 0), { reach: 10 }),
        post(new Date(2026, 11, 21, 0, 0), { reach: 5 }),
        post(new Date(2026, 11, 20, 23, 59)),
        post(new Date(2026, 5, 1)),
      ],
      now
    );
    expect(weeks).toHaveLength(26);
    expect(weeks[25].start).toEqual(new Date(2026, 11, 21));
    expect(weeks[25].end).toEqual(new Date(2026, 11, 27));
    expect(weeks[25].totals).toMatchObject({ reach: 15, likes: 2, views: null });
    expect(weeks[24].totals).toMatchObject({ reach: null, likes: 1 });
    expect(weeks[23].posts).toEqual([]);
    expect(weeks[0].start).toEqual(new Date(2026, 5, 29));
    expect(weeks.reduce((sum, week) => sum + week.posts.length, 0)).toBe(3);
  });
});
