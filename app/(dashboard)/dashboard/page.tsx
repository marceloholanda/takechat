"use client";

/**
 * Dashboard Home Page
 *
 * The particle scene gathers while the numbers load, and then the month's
 * results, the top keywords, the last 7 days and the recent activity.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { AccountOption } from "@/components/account-select";
import ParticleScene from "@/components/nucleo/particle-scene";
import PixelText from "@/components/nucleo/pixel-text";
import { Bracket, Chip, Leader, LoadingLabel } from "@/components/nucleo/ui";
import StatusBadge from "@/components/status-badge";

interface DashboardStats {
  userName: string | null;
  contactsCount: number;
  totalAutomations: number;
  activeAutomations: number;
  dmsSentToday: number;
  dmsSentWeek: number;
  dmsSentMonth: number;
  dmsSkippedMonth: number;
  dmsFailedMonth: number;
  totalDMs: number;
  clicksThisMonth: number;
  totalClicks: number;
  ctrThisMonth: number;
  instagramAccounts: AccountOption[];
  selectedInstagramAccountId: string | null;
  topKeywords: { keyword: string; count: number }[];
  dailyDMs: { date: string; count: number }[];
  recentLogs: Array<{
    id: string;
    commenterName: string | null;
    commentText: string;
    status: string;
    createdAt: string;
    automation: { name: string };
    instagramAccount?: { username: string };
  }>;
}

// Width of the text columns beside the scene on a wide screen, in pixels.
const COLUMNS: [number, number] = [350, 392];
const TOP_KEYWORD_CARDS = 3;
const FEED_ITEMS = 3;

export default function DashboardPage() {
  const { t, label, locale } = useI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (selectedAccountId !== "all") {
      params.set("instagramAccountId", selectedAccountId);
    }

    fetch(`/api/dashboard/stats${params.size ? `?${params}` : ""}`, { cache: "no-store", signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) { setStats(data.data); setError(false); }
        else setError(true);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); } });
    return () => controller.abort();
  }, [selectedAccountId, refreshVersion]);

  function refresh() {
    setRefreshing(true);
    setRefreshVersion(version => version + 1);
  }

  function handleAccountChange(accountId: string) {
    if (accountId === selectedAccountId) return;
    setRefreshing(true);
    setSelectedAccountId(accountId);
  }

  const failedToLoad = error && !stats;
  const accounts = stats?.instagramAccounts ?? [];
  const maxDM = Math.max(...(stats?.dailyDMs.map((d) => d.count) ?? [1]), 1);
  const comments = stats
    ? stats.dmsSentMonth + stats.dmsSkippedMonth + stats.dmsFailedMonth
    : 0;
  const month = new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date());
  const number = (value: number) => value.toLocaleString(locale);

  return (
    <div>
      <div className="relative -mx-5 -mt-5 px-5 lg:-mx-6 lg:min-h-[calc(100dvh-var(--top-bar))] lg:px-6">
        <ParticleScene
          shapes={["ring", "bubble", "heart"]}
          fit={0.88}
          columns={COLUMNS}
          className="absolute inset-x-0 top-9 h-[400px] [mask-image:linear-gradient(transparent,#000_8%,#000_80%,transparent)] lg:inset-y-0 lg:h-auto lg:[mask-image:linear-gradient(transparent,#000_8%)]"
        />

        {loading && (
          <LoadingLabel
            title={t("Loading")}
            detail={t("Gathering your comments")}
            className="absolute inset-x-5 top-[430px] text-center lg:top-auto lg:bottom-16"
          />
        )}

        {failedToLoad && !loading && (
          <div role="alert" className="relative pt-[430px] text-center lg:pt-[60vh]">
            <p>{t("Failed to load dashboard")}</p>
            <button type="button" onClick={refresh} disabled={refreshing} className="btn mt-4">
              {refreshing ? t("Refreshing...") : t("Try again")}
            </button>
          </div>
        )}

        {stats && (
          <div
            aria-busy={refreshing}
            className="relative lg:grid lg:grid-cols-[330px_minmax(0,1fr)_344px] lg:grid-rows-[auto_1fr] lg:pr-10"
          >
            {/* Accounts */}
            <div className="rise min-h-11 lg:col-start-1 lg:row-start-1 lg:pt-6">
              {accounts.length > 1 && (
                <div
                  role="group"
                  aria-label={t("Instagram account")}
                  className="scroll-plain -mx-5 flex gap-1.5 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0"
                >
                  <Chip active={selectedAccountId === "all"} onClick={() => handleAccountChange("all")}>
                    {t("All")}
                  </Chip>
                  {accounts.map((account) => (
                    <Chip
                      key={account.id}
                      active={selectedAccountId === account.id}
                      onClick={() => handleAccountChange(account.id)}
                    >
                      <span className="raw">@{account.username}</span>
                    </Chip>
                  ))}
                </div>
              )}
            </div>

            {/* The month's results */}
            <div className="over-scene mt-[345px] space-y-7 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:pt-10">
              <section className="rise" style={{ animationDelay: "0.05s" }}>
                <Bracket as="p">{month}</Bracket>
                <h1>
                  <span className="figure -ml-1 block text-[clamp(5.5rem,27vw,7.25rem)] tracking-[-0.09em]">
                    {number(stats.dmsSentMonth)}
                  </span>
                  <span className="mt-2 block normal-case">
                    {t("DMs sent from {count} comments.", { count: number(comments) })}
                  </span>
                </h1>
              </section>

              <section className="rise" style={{ animationDelay: "0.15s" }}>
                <Bracket className="mb-2">{t("Result")}</Bracket>
                <dl className="grid gap-x-6 gap-y-1 min-[420px]:grid-cols-2 lg:grid-cols-1">
                  <Leader label={t("Clicks")} value={number(stats.clicksThisMonth)} />
                  <Leader label={t("CTR")} value={`${number(stats.ctrThisMonth)}%`} />
                  <Leader label={t("Skipped replies")} value={number(stats.dmsSkippedMonth)} />
                  <Leader label={t("Failures")} value={number(stats.dmsFailedMonth)} />
                  <Leader label={t("Active Campaigns")} value={number(stats.activeAutomations)} />
                  <Leader label={t("Contacts")} value={number(stats.contactsCount)} />
                </dl>
              </section>

              <section className="rise" style={{ animationDelay: "0.25s" }}>
                <div className="mb-2 flex items-center justify-between gap-4">
                  <Bracket>{t("Now")}</Bracket>
                  <button
                    type="button"
                    onClick={refresh}
                    disabled={refreshing}
                    className="-my-3 min-h-11 text-muted hover:text-accent disabled:text-accent"
                  >
                    {refreshing ? t("Refreshing...") : t("Refresh")}
                  </button>
                </div>
                {error && (
                  <p role="alert" className="mb-2 text-error">
                    {t("Failed to load dashboard")}
                  </p>
                )}
                {stats.recentLogs.length === 0 ? (
                  <p className="text-muted">{t("No activity yet")}</p>
                ) : (
                  <ul className="space-y-2.5">
                    {stats.recentLogs.slice(0, FEED_ITEMS).map((log) => (
                      <li key={log.id}>
                        <p className="truncate">
                          <time dateTime={log.createdAt} className="text-muted">
                            {new Date(log.createdAt).toLocaleTimeString(locale, {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </time>{" "}
                          <span className="text-white">@{log.commenterName ?? "unknown"}</span>
                        </p>
                        <p className="flex gap-2 text-muted">
                          <span className="min-w-0 truncate">“{log.commentText}”</span>
                          <span aria-hidden="true">-&gt;</span>
                          <StatusBadge status={log.status} />
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <nav className="rise" style={{ animationDelay: "0.35s" }} aria-label={t("Go to")}>
                <Bracket as="p" className="mb-1">{t("Go to")}</Bracket>
                {(
                  [
                    ["/campaigns/new", t("New Campaign")],
                    ["/inbox", t("Inbox")],
                    ["/logs", t("See activity")],
                  ] as const
                ).map(([href, text]) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex min-h-11 items-center gap-2 underline underline-offset-4 hover:text-accent lg:min-h-8"
                  >
                    {text} <span aria-hidden="true">-&gt;</span>
                  </Link>
                ))}
              </nav>
            </div>

            {/* Top keywords */}
            <section className="mt-10 lg:col-start-1 lg:row-start-2 lg:mt-8 lg:pb-10">
              <Bracket className="mb-3">{t("Top Keywords")}</Bracket>
              {stats.topKeywords.length === 0 && (
                <div className="border-t border-border pt-4">
                  <p className="text-muted">{t("No keyword matches yet")}</p>
                  <Link href="/campaigns/new" className="btn mt-4">{t("Create Campaign")}</Link>
                </div>
              )}
              {stats.topKeywords.slice(0, TOP_KEYWORD_CARDS).map((keyword, index) => (
                <article
                  key={keyword.keyword}
                  className="rise border-t border-border py-3.5"
                  style={{ animationDelay: `${0.1 + index * 0.1}s` }}
                >
                  <div className="flex h-24 items-center overflow-hidden border border-border bg-surface px-5 text-accent lg:h-[104px]">
                    <PixelText text={keyword.keyword} height={46} className="shrink" />
                  </div>
                  <div className="mt-2 flex justify-between gap-4">
                    <span className="raw truncate text-white">{keyword.keyword}</span>
                    <span className="shrink-0 text-muted">
                      {t(keyword.count === 1 ? "{count} comment" : "{count} comments", { count: number(keyword.count) })}
                    </span>
                  </div>
                </article>
              ))}
              {stats.topKeywords.length > TOP_KEYWORD_CARDS && (
                <dl className="space-y-1 border-t border-border pt-3.5">
                  {stats.topKeywords.slice(TOP_KEYWORD_CARDS).map((keyword) => (
                    <Leader
                      key={keyword.keyword}
                      label={<span className="raw">{keyword.keyword}</span>}
                      value={number(keyword.count)}
                    />
                  ))}
                </dl>
              )}
            </section>
          </div>
        )}
      </div>

      {stats && (
        <div className="mt-10 grid gap-10 border-t border-border pt-6 lg:mt-0 lg:grid-cols-2 lg:gap-14">
          {/* Last 7 days, as columns of dots */}
          <section>
            <Bracket>{t("DMs — Last 7 Days")}</Bracket>
            <ol className="mt-6 grid grid-cols-7 gap-3 [--chart:168px] sm:gap-5 lg:[--chart:420px]">
              {stats.dailyDMs.map((day, index) => {
                const today = index === stats.dailyDMs.length - 1;
                return (
                  <li key={index} className="flex flex-col justify-end">
                    <span className={`text-lg font-light tracking-tight ${today ? "text-white" : ""}`}>
                      {day.count}
                    </span>
                    <span
                      className={`dots grow-up mt-2 block min-h-[7px] ${today ? "bg-white" : "bg-accent"}`}
                      style={{
                        height: `calc(${(day.count / maxDM).toFixed(3)} * var(--chart))`,
                        animationDelay: `${index * 0.06}s`,
                      }}
                    />
                    <span className="mt-2 truncate text-xs uppercase text-muted">{label(day.date)}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Recent activity */}
          <section className="min-w-0">
            <Bracket className="mb-4">{t("Recent Activity")}</Bracket>
            {stats.recentLogs.length === 0 ? (
              <p className="text-muted">{t("No activity yet")}</p>
            ) : (
              <ul className="border-t border-border">
                {stats.recentLogs.map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-4 border-b border-border py-3">
                    <div className="min-w-0">
                      <p className="truncate text-white">@{log.commenterName ?? "unknown"}</p>
                      <p className="truncate text-xs text-muted">
                        {log.instagramAccount ? `@${log.instagramAccount.username} · ` : ""}
                        {log.commentText}
                      </p>
                    </div>
                    <StatusBadge status={log.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
