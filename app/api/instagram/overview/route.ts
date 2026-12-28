import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import {
  getAllUserMedia,
  getMediaInsights,
  PermissionError,
} from "@/lib/instagram/provider";
import { createInstagramContext } from "@/lib/instagram/provider";
import {
  insightMetrics,
  mapWithConcurrency,
  toOverviewPost,
} from "@/lib/instagram/overview-posts";
import { getXDatabase, listXAccounts, listXPosts } from "@/lib/x/store";
import {
  ensureFollowerHistory,
  getFollowerHistory,
  type FollowerHistoryPoint,
} from "@/lib/reports/follower-history";

// Allow time for paginated media + per-post insight calls on larger accounts.
export const maxDuration = 60;

// Safety ceiling for "all time": bounds pagination and the number of
// per-media insight requests so we can't hammer the API or time out.
const MAX_POSTS = 500;

// How many insight requests to run at once.
const INSIGHTS_CONCURRENCY = 8;
const X_FOLLOWER_DAYS = 90;

export interface OverviewPost {
  id: string;
  caption: string | null;
  permalink: string | null;
  thumbnailUrl: string | null;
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

export interface OverviewResponse {
  account: { id: string; username: string } | null;
  unavailableAccounts: string[];
  accounts: Array<{ id: string; username: string }>;
  requestedCount: "all" | number;
  truncated: boolean;
  insightsAvailable: boolean;
  /** Current follower total, or null if Instagram did not return it. */
  followers: number | null;
  /**
   * Follower total per day, ascending. Independent of the selected post range —
   * limited to what has been snapshotted plus any 30-day insights backfill.
   */
  followerHistory: FollowerHistoryPoint[];
  totals: {
    posts: number;
    views: number;
    reach: number;
    likes: number;
    comments: number;
    saved: number;
    shares: number;
    interactions: number;
  };
  posts: OverviewPost[];
  provider?: "META" | "ZERNIO";
  /** Imported X profiles, or null where X is not offered. */
  x: Array<{ handle: string; followers: number | null; importedAt: string }> | null;
  limitations?: string[];
}

export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const selectedId = request.nextUrl.searchParams.get("instagramAccountId");
  try {
    const allAccounts = await prisma.instagramAccount.findMany({ where: { workspaceId }, orderBy: { connectedAt: "desc" } });
    const selected = selectedId && selectedId !== "all" ? allAccounts.filter(a => a.id === selectedId) : allAccounts;
    const xDatabase = getXDatabase();
    // X is an extra: without it the Instagram numbers still have to show.
    const xAccounts = xDatabase ? await listXAccounts(xDatabase, workspaceId).catch(error => {
      console.warn("[Instagram Overview] X unavailable:", error instanceof Error ? error.message : error);
      return [];
    }) : [];
    const selectedX = selectedId && selectedId !== "all" ? xAccounts.filter(a => a.id === selectedId) : xAccounts;
    if (!selected.length && !selectedX.length) return NextResponse.json({ success: false, error: "Instagram account not connected. Please connect your account first." }, { status: 400 });
    const countParam = request.nextUrl.searchParams.get("count");
    const parsedCount = countParam ? Number.parseInt(countParam, 10) : NaN;
    const requestedCount: "all" | number = countParam === "all" ? "all" : Number.isFinite(parsedCount) ? Math.max(parsedCount, 1) : 50;
    const target = requestedCount === "all" ? MAX_POSTS : Math.min(requestedCount, MAX_POSTS);

    // Load up to target from each account, then select the newest posts globally.
    // This keeps the limit meaningful even when one account has more posts.
    const loaded = await mapWithConcurrency(selected, 3, async account => {
      try {
        const context = await createInstagramContext(account);
        const media = await getAllUserMedia({ context, max: target });
        let followers: number | null = null;
        let history: FollowerHistoryPoint[] = [];
        try {
          followers = await ensureFollowerHistory({ id: account.id, instagramId: account.instagramId }, context);
          history = await getFollowerHistory(account.id);
        } catch (error) {
          console.warn("[Instagram Overview] Follower history unavailable:", error instanceof Error ? error.message : error);
        }
        return { account, context, media, followers, history };
      } catch (error) {
        console.warn("[Instagram Overview] Account unavailable:", error instanceof Error ? error.message : error);
        return null;
      }
    });
    const unavailableAccounts = selected.filter((_, index) => !loaded[index]).map(account => account.username);
    const successful = loaded.filter((item): item is NonNullable<typeof item> => item !== null);
    if (!successful.length && !selectedX.length) return NextResponse.json({ success: false, error: "Failed to load Instagram overview" }, { status: 502 });
    const xPosts = xDatabase ? (await Promise.all(selectedX.map(account => listXPosts(xDatabase, workspaceId, account, { limit: target })))).flat() : [];
    const newest = <T extends { timestamp: string }>(items: T[]) => items.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    const instagramMedia = newest(successful.flatMap(item => item.media.map(media => ({ timestamp: media.timestamp, media, context: item.context, username: item.account.username }))));
    // The count goes for each network. X has many more posts a day, and in one
    // list it would push Instagram's out and make its numbers fall.
    const chosen = newest([
      ...instagramMedia.slice(0, target),
      ...newest(xPosts.map(post => ({ timestamp: post.timestamp, post }))).slice(0, target),
    ]);
    const truncated = requestedCount === "all" && (instagramMedia.length > target || xPosts.length >= MAX_POSTS || successful.some(item => item.media.length >= MAX_POSTS));
    let insightsFailed = false;
    let insightsRead = false;
    const posts = await mapWithConcurrency(chosen, INSIGHTS_CONCURRENCY, async (item): Promise<OverviewPost> => {
      if ("post" in item) return item.post;
      const { media, context, username } = item;
      try {
        const insights = await getMediaInsights({ context, mediaId: media.id, metrics: insightMetrics(media) });
        insightsRead = true;
        return toOverviewPost(media, username, insights);
      } catch (error) {
        if (error instanceof PermissionError) insightsFailed = true;
        else console.warn("[Instagram Overview] Media insights unavailable:", error instanceof Error ? error.message : error);
        return toOverviewPost(media, username, null);
      }
    });
    const totals = posts.reduce((acc, p) => ({ posts: acc.posts + 1, views: acc.views + (p.views ?? 0), reach: acc.reach + (p.reach ?? 0), likes: acc.likes + p.likes, comments: acc.comments + p.comments, saved: acc.saved + (p.saved ?? 0), shares: acc.shares + (p.shares ?? 0), interactions: acc.interactions + p.likes + p.comments + (p.saved ?? 0) + (p.shares ?? 0) }), { posts: 0, views: 0, reach: 0, likes: 0, comments: 0, saved: 0, shares: 0, interactions: 0 });

    // Only sum dates where every selected account has a snapshot. Filling in
    // missing days would invent follower counts for accounts without history.
    const histories = successful.map(item => new Map(item.history.map(point => [point.date, point.followers])));
    const countedX = selectedX.filter(account => account.followers !== null);
    if (!successful.length && countedX.length) histories.push(new Map(countedX[0].followerHistory.slice(-X_FOLLOWER_DAYS).map(point => [point.date, point.followers])));
    // X only moves with an import. Its last total stands in for the days since,
    // so that a late import does not hide what Instagram gained meanwhile.
    for (const { followerHistory } of successful.length ? countedX : countedX.slice(1)) {
      histories.push(new Map([...histories[0].keys()].flatMap(date => {
        const last = followerHistory.findLast(point => point.date <= date);
        return last ? [[date, last.followers] as const] : [];
      })));
    }
    const dates = unavailableAccounts.length || histories.length === 0 ? [] : [...histories[0].keys()].filter(date => histories.every(history => history.has(date))).sort();
    const followerHistory: FollowerHistoryPoint[] = dates.map((date, index) => {
      const followers = histories.reduce((sum, history) => sum + history.get(date)!, 0);
      const previous = index ? histories.reduce((sum, history) => sum + history.get(dates[index - 1])!, 0) : null;
      return { date, followers, delta: previous === null ? null : followers - previous };
    });
    const followerCounts = [...successful, ...countedX].map(item => item.followers);
    const followers = unavailableAccounts.length || !followerCounts.length || followerCounts.includes(null) ? null : followerCounts.reduce<number>((sum, count) => sum + count!, 0);
    const data: OverviewResponse = {
      account: selectedId && selectedId !== "all" ? { id: selectedId, username: [...selected, ...selectedX][0].username } : null,
      accounts: [...allAccounts, ...xAccounts].map(account => ({ id: account.id, username: account.username })),
      unavailableAccounts, requestedCount, truncated, insightsAvailable: !insightsFailed && (insightsRead || chosen.every(item => "post" in item)), followers, followerHistory, totals, posts,
      provider: selected.length === 1 ? selected[0].provider : undefined,
      x: xDatabase ? xAccounts.map(({ handle, followers, importedAt }) => ({ handle, followers, importedAt })) : null,
      limitations: successful.some(item => item.account.provider === "ZERNIO") ? ["Post reporting covers the 25 most recent Instagram posts.", "Insights and follower history require the Zernio Analytics add-on and reflect its last sync. Missing metrics remain unavailable."] : [],
    };
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[Instagram Overview] Error:", error);
    return NextResponse.json({ success: false, error: "Failed to load Instagram overview" }, { status: 500 });
  }
}
