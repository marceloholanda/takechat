import type { OverviewPost } from "@/app/api/instagram/overview/route";
import type { InstagramMedia, InstagramMediaInsights } from "@/lib/meta/client";

/** Map over items with a bounded number of in-flight async operations. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    worker()
  );
  await Promise.all(workers);
  return results;
}

/** Metrics to ask for one post. Some accounts reject `views` on images. */
export function insightMetrics(media: InstagramMedia): string[] {
  const video =
    media.media_product_type === "REELS" || media.media_type === "VIDEO";
  return [...(video ? ["views"] : []), "reach", "saved", "shares", "total_interactions"];
}

export function toOverviewPost(
  media: InstagramMedia,
  username: string,
  insights: InstagramMediaInsights | null
): OverviewPost {
  return {
    id: media.id,
    username,
    caption: media.caption?.trim().slice(0, 120) ?? null,
    permalink: media.permalink ?? null,
    thumbnailUrl: media.thumbnail_url ?? media.media_url ?? null,
    mediaType: media.media_product_type ?? media.media_type,
    timestamp: media.timestamp,
    views: insights?.views ?? null,
    reach: insights?.reach ?? null,
    likes: media.like_count ?? 0,
    comments: media.comments_count ?? 0,
    saved: insights?.saved ?? null,
    shares: insights?.shares ?? null,
  };
}
