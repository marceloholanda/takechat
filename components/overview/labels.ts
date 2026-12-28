import type { StaticMessageKey } from "@/lib/i18n";
import type { Metric } from "@/lib/overview-insights";

export const METRIC_LABELS: Record<Metric, StaticMessageKey> = {
  reach: "Reach",
  views: "Views",
  likes: "Likes",
  comments: "Comments",
  saved: "Saved",
  shares: "Shares",
};

const FORMATS: Record<string, StaticMessageKey> = {
  REELS: "Reels",
  FEED: "Feed",
  STORY: "Story",
  CAROUSEL_ALBUM: "Carousel",
  IMAGE: "Photo",
  VIDEO: "Video",
  X_MEDIA: "X with media",
  X_TEXT: "X text only",
};

/** True for posts that came from X instead of Instagram. */
export const isXPost = (post: { mediaType: string }) => post.mediaType.startsWith("X_");

/** Name of a post format, or null for one Instagram added later. */
export function formatLabel(mediaType: string): StaticMessageKey | null {
  return Object.hasOwn(FORMATS, mediaType) ? FORMATS[mediaType] : null;
}
