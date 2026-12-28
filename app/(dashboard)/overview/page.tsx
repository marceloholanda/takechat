"use client";

/**
 * Instagram Overview Page
 *
 * Aggregate reach/engagement across your recent posts, with charts and a ranking,
 * plus the last six months week by week and where they lead.
 * Views / reach / saved / shares come from Instagram media insights (requires
 * the insights permission); likes and comments are always available.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import AccountSelect from "@/components/account-select";
import { DotBlock, LoadingLabel, PageHead } from "@/components/nucleo/ui";
import FollowerChart from "@/components/follower-chart";
import OverviewCharts from "@/components/overview-charts";
import XImport from "@/components/overview/x-import";
import { useHistory } from "@/components/overview/use-history";
import { formatPercent } from "@/lib/format";
import { engagementRate } from "@/lib/overview-insights";
import type { OverviewResponse } from "@/app/api/instagram/overview/route";

const COUNT_OPTIONS = [
  { value: "25", label: "Last 25" },
  { value: "50", label: "Last 50" },
  { value: "100", label: "Last 100" },
  { value: "all", label: "All time" },
] as const;

export default function OverviewPage() {
  const { t, locale } = useI18n();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [count, setCount] = useState("50");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  // Every account at once: choosing one of them then only filters.
  const history = useHistory(data?.accounts ?? [], refreshVersion);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (selectedAccountId !== "all") {
      params.set("instagramAccountId", selectedAccountId);
    }
    params.set("count", count);

    fetch(`/api/instagram/overview?${params}`, { cache: "no-store", signal: controller.signal })
      .then((r) => r.json())
      .then((res) => {
        if (res.success) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Failed to load overview");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError("Failed to load overview"); })
      .finally(() => { if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); } });
    return () => controller.abort();
  }, [selectedAccountId, count, refreshVersion]);

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
  }

  function handleCountChange(next: string) {
    setLoading(true);
    setCount(next);
  }

  function refresh() {
    setError(null);
    setRefreshing(true);
    setRefreshVersion(version => version + 1);
  }

  if (loading) {
    return (
      <div className="space-y-10">
        <h1 className="page-title">{t("Overview")}</h1>
        <LoadingLabel title={t("Loading")} detail={t("Reading your posts")} />
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="border-t border-border pt-3">
              <DotBlock className="h-[7px] w-16" />
              <DotBlock className="mt-3 h-[42px] w-28 max-w-full" />
            </div>
          ))}
        </div>
        <DotBlock className="h-[266px]" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="panel p-8 text-center">
        <p className="mb-4 text-error">{error === "Failed to load overview" ? t("Failed to load overview") : error}</p>
        <button type="button" onClick={refresh} disabled={refreshing} className="btn">{refreshing ? t("Refreshing...") : t("Try again")}</button>
        {error.includes("connect") && (
          <a
            href="/api/instagram/connect"
            className="btn btn-primary ml-2"
          >
            {t("Connect Instagram")}
          </a>
        )}
      </div>
    );
  }

  if (!data) return null;

  const { totals, posts, accounts, insightsAvailable, followers, followerHistory } =
    data;
  const engagement = engagementRate(posts);
  const ofAccount = (username: string) => !data.account || data.account.username === username;

  return (
    <div className="space-y-10">
      {data.limitations?.map(note => <p key={note} className="text-sm text-muted">{note}</p>)}
      <PageHead
        title={t("Overview")}
        description={
          <>
            {data.provider !== "ZERNIO" && data.requestedCount === "all" ? t("All-time") : t("Recent")} —{" "}
            {t(totals.posts === 1 ? "{count} post" : "{count} posts", { count: totals.posts })} {data.account ? <>{t("from @")}{data.account.username}</> : `· ${t("All accounts")}`}
            {data.truncated ? t(" (capped at {count})", { count: totals.posts }) : ""}
            {/* Kept out of the numbers below: those sum the selected posts,
                whereas this is a current account-level total. */}
            {followers !== null && ` · ${followers.toLocaleString(locale)} ${t("followers")}`}
            {engagement !== null && ` · ${formatPercent(engagement, locale)} ${t("engagement")}`}
          </>
        }
        actions={
          <div className="grid w-full grid-cols-[1.2fr_1fr] items-end gap-2 sm:flex sm:w-auto">
            {accounts.length > 1 && (
              <AccountSelect
                accounts={accounts.map((a) => ({
                  id: a.id,
                  username: a.username,
                  instagramId: a.id,
                }))}
                label={t("Account")}
                value={selectedAccountId}
                onChange={handleAccountChange}
              />
            )}
            <label className="flex flex-col gap-2">
              <span className="text-xs uppercase text-muted">{t("Range")}</span>
              <select
                value={count}
                onChange={(e) => handleCountChange(e.target.value)}
                className="field px-2.5 tracking-tight sm:px-3.5"
              >
                {COUNT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.label)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={refresh} disabled={refreshing} aria-busy={refreshing} className="btn col-span-2">
              {refreshing ? t("Refreshing...") : t("Refresh")}
            </button>
          </div>
        }
      />

      {data.unavailableAccounts.length > 0 && (
        <p className="border border-border p-4 text-muted">
          {t("Some accounts could not be loaded; totals are incomplete.")} {data.unavailableAccounts.map(name => `@${name}`).join(", ")}
        </p>
      )}
      {!insightsAvailable && (
        <div className="panel p-4 sm:p-5">
          <p className="text-sm text-foreground">
            {t("Views, reach, saved and shares need the insights permission.")}
          </p>
          <p className="text-sm text-muted mt-1">
            {t("Reconnect your account to grant it — likes and comments are shown in the meantime.")}
          </p>
          <a
            href="/api/instagram/connect"
            className="btn mt-4"
          >
            {t("Reconnect Instagram")}
          </a>
        </div>
      )}

      <OverviewCharts
        posts={posts}
        totals={totals}
        history={{
          loading: history.loading,
          posts: history.posts.filter((post) => ofAccount(post.username)),
          failed: history.failed.filter(ofAccount),
        }}
        manyAccounts={!data.account}
        followers={followers}
        followerHistory={followerHistory}
      >
        {/* Account-level, independent of the post range. */}
        <FollowerChart data={followerHistory} followers={followers} />
      </OverviewCharts>
      {data.x && <XImport profiles={data.x} onImported={refresh} />}
    </div>
  );
}
