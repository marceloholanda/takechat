"use client";

/**
 * Campaigns List Page
 *
 * Shows all campaigns as cards with toggle and delete.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chip, DotBlock, LoadingLabel, PageHead, Toggle } from "@/components/nucleo/ui";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { readCache, writeCache } from "@/lib/client-cache";

interface Campaign {
  id: string;
  name: string;
  goal: string | null;
  postId: string | null;
  postUrl: string | null;
  pendingNextReel: boolean;
  matchAnyPost: boolean;
  keywords: string[];
  matchAnyWord: boolean;
  dmMessage: string;
  openingDmEnabled: boolean;
  openingDmMessage: string | null;
  openingDmButtonLabel: string | null;
  publicReplyEnabled: boolean;
  publicReplyMessage: string | null;
  publicReplyMessages: string[];
  requireFollow: boolean;
  followPromptMessage: string | null;
  followPromptButtonLabel: string | null;
  isActive: boolean;
  wholeWordMatch: boolean;
  instagramAccountId: string;
  instagramAccount: {
    username: string;
    instagramId: string;
  };
  reportShareSlug: string | null;
  reportShareEnabled: boolean;
  reportUrl: string | null;
  createdAt: string;
  _count: { dmLogs: number };
  trackedLinks: Array<{
    id: string;
    slug: string;
    label: string | null;
    destinationUrl: string;
    trackedUrl: string;
    _count: { clicks: number };
  }>;
  analytics: {
    sent: number;
    skipped: number;
    failed: number;
    clicks: number;
    ctr: number;
    topKeywords: { keyword: string; count: number }[];
  };
}

export default function CampaignsPage() {
  const { t, label, locale } = useI18n();
  const router = useRouter();
  const [automations, setAutomations] = useState<Campaign[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [loading, setLoading] = useState(true);
  // postId -> current thumbnail URL, fetched live (Instagram URLs expire, so
  // they are never stored on the campaign).
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  // postId -> video URL for reels, so a campaign thumbnail can play on click.
  const [videos, setVideos] = useState<Record<string, string>>({});
  // The reel currently playing in the lightbox (null when closed).
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    postUrl: string | null;
  } | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">(
    "all"
  );

  const fetchAutomations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedAccountId !== "all") {
        params.set("instagramAccountId", selectedAccountId);
      }
      const res = await fetch(
        `/api/automations${params.size ? `?${params}` : ""}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.success) setAutomations(data.data);
    } catch (err) {
      console.error("Failed to fetch campaigns:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setAccounts(payload.data.instagramAccounts ?? []);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAutomations();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchAutomations]);

  // Fetch fresh post thumbnails (and reel video URLs) for the accounts in view
  // and map them by postId. Cache-first so they show instantly on a return
  // visit. Instagram URLs expire, so they are never stored on the campaign.
  useEffect(() => {
    if (automations.length === 0) return;
    let cancelled = false;
    const accountIds = Array.from(
      new Set(automations.map((a) => a.instagramAccountId))
    ).sort();
    const cacheKey = `ig-media:${accountIds.join(",")}`;

    const cached = readCache<{
      thumbs: Record<string, string>;
      videos: Record<string, string>;
    }>(cacheKey, 15 * 60 * 1000);
    // Hydrating state from cache is a legitimate effect use here.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (cached.data) {
      setThumbnails(cached.data.thumbs);
      setVideos(cached.data.videos);
    }
    /* eslint-enable react-hooks/set-state-in-effect */

    Promise.all(
      accountIds.map((accountId) =>
        fetch(`/api/instagram/posts?instagramAccountId=${accountId}&limit=50`)
          .then((res) => res.json())
          .then((payload) =>
            payload.success
              ? (payload.data as {
                  id: string;
                  media_type?: string;
                  media_url?: string;
                  thumbnail_url?: string;
                }[])
              : []
          )
          .catch(() => [])
      )
    ).then((lists) => {
      if (cancelled) return;
      const thumbs: Record<string, string> = {};
      const vids: Record<string, string> = {};
      for (const list of lists) {
        for (const media of list) {
          const url = media.thumbnail_url ?? media.media_url;
          if (url) thumbs[media.id] = url;
          if (media.media_type === "VIDEO" && media.media_url) {
            vids[media.id] = media.media_url;
          }
        }
      }
      setThumbnails(thumbs);
      setVideos(vids);
      writeCache(cacheKey, { thumbs, videos: vids });
    });

    return () => {
      cancelled = true;
    };
  }, [automations]);

  // Close the reel lightbox on Escape.
  useEffect(() => {
    if (!playingVideo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlayingVideo(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playingVideo]);

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
  }

  async function toggleActive(id: string, isActive: boolean) {
    try {
      await fetch(`/api/automations?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      setAutomations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isActive: !isActive } : a))
      );
    } catch (err) {
      console.error("Failed to toggle:", err);
    }
  }

  async function copyReelUrl(auto: Campaign) {
    setMenuOpenId(null);
    if (!auto.postUrl) return;
    try {
      await navigator.clipboard.writeText(auto.postUrl);
      setCopiedId(auto.id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === auto.id ? null : cur)),
        1500
      );
    } catch (err) {
      console.error("Failed to copy reel URL:", err);
    }
  }

  async function deleteAutomation(id: string) {
    if (!confirm(t("Delete this campaign? This cannot be undone."))) return;
    try {
      await fetch(`/api/automations?id=${id}`, { method: "DELETE" });
      setAutomations((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error("Failed to delete:", err);
    }
  }

  // The copy is made server-side from the stored campaign, so settings this
  // list never loads (the DM trigger, the follow-up, the link button label)
  // still come along.
  async function duplicateAutomation(id: string) {
    setMenuOpenId(null);
    try {
      const res = await fetch(`/api/automations/duplicate?id=${id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) void fetchAutomations();
      else console.error("Duplicate failed:", data.error);
    } catch (err) {
      console.error("Failed to duplicate:", err);
    }
  }

  if (loading) {
    return (
      <div className="space-y-8">
        <h1 className="page-title">{t("Campaigns")}</h1>
        <LoadingLabel title={t("Loading")} detail={t("Loading your campaigns")} />
        <div>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="border-t border-border py-6">
              <DotBlock className="h-[21px] w-56 max-w-full" />
              <DotBlock className="mt-4 h-[7px] w-full max-w-xl" />
              <DotBlock className="mt-3 h-[7px] w-40" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const query = search.trim().toLowerCase();
  const filtered = automations.filter((a) => {
    if (statusFilter === "active" && !a.isActive) return false;
    if (statusFilter === "paused" && a.isActive) return false;
    if (!query) return true;
    return (
      a.name.toLowerCase().includes(query) ||
      a.keywords.some((k) => k.toLowerCase().includes(query)) ||
      a.dmMessage.toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-7">
      <PageHead
        title={t("Campaigns")}
        description={
          filtered.length !== automations.length
            ? t("{count} of {total} campaigns", { count: filtered.length, total: automations.length })
            : t(automations.length === 1 ? "{count} campaign" : "{count} campaigns", { count: automations.length })
        }
        actions={
          <>
            {accounts.length > 1 && (
              <AccountSelect
                accounts={accounts}
                value={selectedAccountId}
                onChange={handleAccountChange}
              />
            )}
            <Link href="/campaigns/import" className="btn flex-1 sm:flex-none">
              {t("Import")}
            </Link>
            <Link href="/campaigns/new" className="btn btn-primary flex-1 sm:flex-none">
              {t("New Campaign")}
            </Link>
          </>
        }
      />

      {/* Search + status filter */}
      {automations.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search campaigns by name, keyword, or message…")}
            className="field"
          />
          <div className="flex shrink-0 gap-1.5">
            {(["all", "active", "paused"] as const).map((s) => (
              <Chip key={s} active={statusFilter === s} onClick={() => setStatusFilter(s)}>
                <span className="uppercase">{label(s)}</span>
              </Chip>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {automations.length === 0 && (
        <div className="border-t border-border pt-6">
          <h2 className="text-xl font-light tracking-tight text-white">{t("No campaigns yet")}</h2>
          <p className="mb-6 mt-3 max-w-md text-muted">
            {t("Create your first comment-to-DM campaign to turn a post or reel into a measurable conversation flow.")}
          </p>
          <Link
            href="/campaigns/new"
            className="btn btn-primary"
          >
            {t("Create Campaign")}
          </Link>
        </div>
      )}

      {/* No matches for the current filter */}
      {automations.length > 0 && filtered.length === 0 && (
        <div className="border-t border-border pt-6 text-muted">
          {t("No campaigns match your search.")}
        </div>
      )}

      {/* Campaigns */}
      <div className="border-b border-border">
        {filtered.map((auto) => {
          const videoUrl = auto.postId ? videos[auto.postId] : undefined;
          const thumbnail = auto.postId ? thumbnails[auto.postId] : undefined;
          return (
            <article
              key={auto.id}
              onClick={() => router.push(`/campaigns/${auto.id}`)}
              className="group grid cursor-pointer gap-x-6 gap-y-4 border-t border-border py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)_auto] lg:items-start"
            >
              <div className="flex min-w-0 gap-4">
                {thumbnail &&
                  (videoUrl ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlayingVideo({ url: videoUrl, postUrl: auto.postUrl });
                      }}
                      aria-label={t("Play reel preview")}
                      className="h-20 w-16 shrink-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbnail}
                        alt={t("Campaign reel")}
                        className="h-20 w-16 border border-border object-cover hover:border-accent"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    </button>
                  ) : (
                    <a
                      href={auto.postUrl ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="h-20 w-16 shrink-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbnail}
                        alt={t("Campaign post")}
                        className="h-20 w-16 border border-border object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    </a>
                  ))}
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-light leading-tight tracking-tight">
                    <Link
                      href={`/campaigns/${auto.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-white [overflow-wrap:anywhere] group-hover:text-accent"
                    >
                      {auto.name}
                    </Link>
                  </h2>
                  <p className="mt-1 truncate text-xs">
                    <span className={`uppercase ${auto.isActive ? "text-success" : "text-warning"}`}>
                      {auto.isActive ? t("Active") : t("Paused")}
                    </span>
                    <span className="text-muted"> · @{auto.instagramAccount.username}</span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {auto.keywords.map((kw) => (
                      <span key={kw} className="tag border-accent/50 text-accent">
                        {kw}
                      </span>
                    ))}
                    {auto.pendingNextReel && (
                      <span className="tag border-warning/40 text-warning">
                        {t("Waiting for next reel")}
                      </span>
                    )}
                    {auto.requireFollow && <span className="tag">{t("Follow gate")}</span>}
                    {auto.trackedLinks.length >= 2 && <span className="tag">{t("2 links")}</span>}
                  </div>
                  <p className="mt-3 truncate text-muted">&ldquo;{auto.dmMessage}{t("”")}</p>
                  {auto.trackedLinks[0]?.trackedUrl && (
                    <p className="mt-1 truncate text-xs text-zinc-500">
                      {auto.trackedLinks[0].trackedUrl}
                    </p>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <dl className="grid grid-cols-3 gap-4">
                  {(
                    [
                      [t("sent"), auto.analytics.sent],
                      [t("clicks"), auto.analytics.clicks],
                      [t("CTR"), `${auto.analytics.ctr.toLocaleString(locale)}%`],
                    ] as const
                  ).map(([name, value]) => (
                    <div key={name} className="flex flex-col-reverse">
                      <dt className="truncate text-xs uppercase text-muted">{name}</dt>
                      <dd className="figure text-3xl">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-xs text-muted">
                  {auto._count.dmLogs} {t("runs")} · {auto.analytics.skipped} {t("skipped")} ·{" "}
                  {auto.analytics.failed} {t("failed")}
                </p>
                {auto.analytics.topKeywords.length > 0 && (
                  <p className="mt-1 truncate text-xs text-muted">
                    {auto.analytics.topKeywords
                      .map((keyword) => `${keyword.keyword}: ${keyword.count}`)
                      .join(" · ")}
                  </p>
                )}
              </div>

              {/* Actions */}
              <div
                className="flex cursor-default items-center justify-between gap-2 lg:justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <Toggle
                  on={auto.isActive}
                  onToggle={() => toggleActive(auto.id, auto.isActive)}
                  label={`${auto.isActive ? t("Turn off campaign") : t("Turn on campaign")}: ${auto.name}`}
                />
                <div className="flex items-center gap-2">
                  {auto.postUrl && (
                    <button type="button" onClick={() => void copyReelUrl(auto)} className="btn">
                      {copiedId === auto.id ? t("Copied!") : t("Copy URL")}
                    </button>
                  )}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuOpenId((cur) => (cur === auto.id ? null : auto.id))
                      }
                      aria-label={t("More actions")}
                      aria-expanded={menuOpenId === auto.id}
                      className="btn w-11 px-0 text-lg"
                    >
                      ⋯
                    </button>
                    {menuOpenId === auto.id && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setMenuOpenId(null)}
                        />
                        <div className="absolute right-0 z-20 mt-1 w-44 border border-border-hover bg-surface">
                          <button
                            type="button"
                            onClick={() => void duplicateAutomation(auto.id)}
                            className="block min-h-11 w-full px-4 text-left text-foreground hover:bg-surface-hover"
                          >
                            {t("Duplicate")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpenId(null);
                              void deleteAutomation(auto.id);
                            }}
                            className="block min-h-11 w-full border-t border-border px-4 text-left text-error hover:bg-surface-hover"
                          >
                            {t("Delete")}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Reel lightbox */}
      {playingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="relative flex max-w-full flex-col items-end gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 text-sm">
              {playingVideo.postUrl && (
                <a
                  href={playingVideo.postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center uppercase text-foreground hover:text-accent"
                >
                  {t("Open on Instagram")}
                </a>
              )}
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                className="inline-flex min-h-11 items-center uppercase text-foreground hover:text-accent"
              >
                {t("Close")}
              </button>
            </div>
            <video
              src={playingVideo.url}
              controls
              autoPlay
              loop
              playsInline
              className="max-h-[80vh] max-w-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}
