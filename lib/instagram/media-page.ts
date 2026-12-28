import * as meta from "@/lib/meta/client";
import type { InstagramContext } from "./context";
import { insightMetrics, mapWithConcurrency } from "./overview-posts";
import { getMediaInsights } from "./read-analytics";
import { getUserMedia } from "./read-content";

// Enough posts per request, and few enough to ask for one by one if needed.
const PAGE_SIZE = 50;
const CONCURRENCY = 8;

async function insightsOneByOne(
  context: InstagramContext,
  media: meta.InstagramMedia[]
): Promise<meta.InstagramMediaPage["media"]> {
  let read = 0;
  let failed = 0;
  let stop = false;
  const insights = await mapWithConcurrency(media, CONCURRENCY, async (item) => {
    // When none of the first ones work, the rest would fail the same way.
    if (stop || (read === 0 && failed >= CONCURRENCY)) return null;
    try {
      const values = await getMediaInsights({
        context,
        mediaId: item.id,
        metrics: insightMetrics(item),
      });
      read++;
      return values;
    } catch (error) {
      failed++;
      if (error instanceof meta.RateLimitError) stop = true;
      return null;
    }
  });
  return media.map((item, index) => ({ ...item, insights: insights[index] }));
}

/** A page of posts with their insights, newest first. */
export async function getMediaPageWithInsights({
  context,
  after,
}: {
  context: InstagramContext;
  after?: string;
}): Promise<meta.InstagramMediaPage> {
  if (context.provider !== "META") {
    // Zernio lists its recent posts at once, with no older pages.
    const media = await getUserMedia({ context, limit: PAGE_SIZE });
    return { media: await insightsOneByOne(context, media), after: null };
  }
  try {
    return await meta.getUserMediaPage(context.accessToken, {
      limit: PAGE_SIZE,
      after,
      metrics: ["reach", "views", "saved", "shares"],
    });
  } catch (error) {
    if (
      error instanceof meta.TokenExpiredError ||
      error instanceof meta.RateLimitError
    ) {
      throw error;
    }
    console.warn(
      "[Instagram Overview] Insights by page unavailable, reading post by post:",
      error instanceof Error ? error.message : error
    );
    const page = await meta.getUserMediaPage(context.accessToken, {
      limit: PAGE_SIZE,
      after,
    });
    return { ...page, media: await insightsOneByOne(context, page.media) };
  }
}
