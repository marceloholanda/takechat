import { NextRequest, NextResponse } from "next/server";
import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { getMediaPageWithInsights } from "@/lib/instagram/media-page";
import { toOverviewPost } from "@/lib/instagram/overview-posts";
import { createInstagramContext } from "@/lib/instagram/provider";
import { HISTORY_WEEKS } from "@/lib/overview-insights";
import { getXDatabase, isXAccountId, listXAccounts, listXPosts } from "@/lib/x/store";

export const maxDuration = 60;

const MAX_CURSOR_LENGTH = 1000;
const MAX_X_POSTS = 3000;

export interface OverviewHistoryPage {
  posts: OverviewPost[];
  /** Cursor for the next request, or null once the period is covered. */
  after: string | null;
}

/**
 * Posts of one account over the last months, one page per request. Months of
 * posts do not fit in a single request, so the browser asks page by page.
 */
export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("instagramAccountId");
  const after = request.nextUrl.searchParams.get("after") ?? undefined;
  if (!id || (after && after.length > MAX_CURSOR_LENGTH)) {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }

  // The reader's week can start up to a day away from the server's.
  const since = Date.now() - (HISTORY_WEEKS * 7 + 1) * 86_400_000;
  try {
    if (isXAccountId(id)) {
      const db = getXDatabase();
      const account = db && (await listXAccounts(db, workspaceId)).find((item) => item.id === id);
      if (!account) {
        return NextResponse.json({ success: false, error: "Account not found" }, { status: 404 });
      }
      const data: OverviewHistoryPage = {
        posts: await listXPosts(db, workspaceId, account, {
          since: new Date(since).toISOString(),
          limit: MAX_X_POSTS,
        }),
        after: null,
      };
      return NextResponse.json({ success: true, data });
    }
    const account = await prisma.instagramAccount.findFirst({ where: { id, workspaceId } });
    if (!account) {
      return NextResponse.json({ success: false, error: "Account not found" }, { status: 404 });
    }
    const context = await createInstagramContext(account);
    const page = await getMediaPageWithInsights({ context, after });

    const oldest = page.media.at(-1);
    const covered = !oldest || Date.parse(oldest.timestamp) < since;
    const data: OverviewHistoryPage = {
      posts: page.media
        .filter((media) => Date.parse(media.timestamp) >= since)
        .map((media) => toOverviewPost(media, account.username, media.insights)),
      after: covered ? null : page.after,
    };
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error(
      "[Instagram Overview] History unavailable:",
      error instanceof Error ? error.message : error
    );
    return NextResponse.json(
      { success: false, error: "Failed to load Instagram overview" },
      { status: 502 }
    );
  }
}
