"use client";

/**
 * DM Logs Page
 *
 * Filterable, paginated table of DM logs.
 */

import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState, useCallback } from "react";
import { Chip, DotBlock, PageHead } from "@/components/nucleo/ui";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import StatusBadge from "@/components/status-badge";

interface DmLog {
  id: string;
  commenterId: string;
  commenterName: string | null;
  commentText: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
  automation: { name: string; keywords: string[] };
  instagramAccount: { username: string };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATUS_FILTERS = [
  "ALL",
  "SENT",
  "FAILED",
  "PENDING",
  "SKIPPED_RATE_LIMIT",
  "SKIPPED_PLAN_LIMIT",
  "SKIPPED_DEDUP",
];

function formatTime(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LogsPage() {
  const { t, label, locale } = useI18n();
  const [logs, setLogs] = useState<DmLog[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (selectedAccountId !== "all") {
        params.set("instagramAccountId", selectedAccountId);
      }

      const res = await fetch(`/api/logs?${params}`);
      const data = await res.json();
      if (data.success) {
        setLogs(data.data.logs);
        setPagination(data.data.pagination);
      }
    } catch (err) {
      console.error("Failed to fetch logs:", err);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, selectedAccountId]);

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
      void fetchLogs();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchLogs]);

  function handleFilterChange(status: string) {
    setLoading(true);
    setStatusFilter(status);
    setPage(1);
  }

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
    setPage(1);
  }

  return (
    <div className="space-y-7">
      <PageHead
        title={t("DM Logs")}
        description={
          pagination
            ? t("Showing {start}–{end} of {total}", {
                start: pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1,
                end: Math.min(pagination.page * pagination.limit, pagination.total),
                total: pagination.total,
              })
            : t("Searching the logs")
        }
        actions={
          accounts.length > 1 && (
            <AccountSelect
              accounts={accounts}
              value={selectedAccountId}
              onChange={handleAccountChange}
            />
          )
        }
      />

      {/* Filters */}
      <div
        role="group"
        aria-label={t("Status")}
        className="scroll-plain -mx-5 flex gap-1.5 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0"
      >
        {STATUS_FILTERS.map((status) => (
          <Chip
            key={status}
            active={statusFilter === status}
            onClick={() => handleFilterChange(status)}
          >
            {label(status)}
          </Chip>
        ))}
      </div>

      <div aria-busy={loading}>
        {loading ? (
          <div role="status" aria-label={t("Loading")} className="border-t border-border">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="border-b border-border py-4">
                <DotBlock className="h-[14px] w-44" />
                <DotBlock className="mt-2 h-[7px] w-full max-w-lg" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <p className="border-t border-border pt-6 text-muted">{t("No logs found")}</p>
        ) : (
          <>
            {/* Six columns do not fit a phone, so there each log is a card. */}
            <ul className="border-t border-border lg:hidden">
              {logs.map((log) => (
                <li key={log.id} className="border-b border-border py-3.5">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="truncate text-white">
                      @{log.commenterName ?? log.commenterId.slice(0, 8)}
                    </span>
                    <StatusBadge status={log.status} />
                  </div>
                  <p className="mt-1 line-clamp-2">“{log.commentText}”</p>
                  <p className="mt-1 truncate text-xs text-muted">
                    {formatTime(log.createdAt, locale)} · {log.automation.name} · @
                    {log.instagramAccount.username}
                  </p>
                </li>
              ))}
            </ul>

            <table className="hidden w-full table-fixed lg:table">
              <thead>
                <tr className="border-y border-border text-left text-xs text-muted">
                  <th className="w-[17%] py-3 pr-4 font-normal">{t("Commenter")}</th>
                  <th className="py-3 pr-4 font-normal">{t("Comment")}</th>
                  <th className="w-[18%] py-3 pr-4 font-normal">{t("Campaign")}</th>
                  <th className="w-[15%] py-3 pr-4 font-normal">{t("Account")}</th>
                  <th className="w-[12%] py-3 pr-4 font-normal">{t("Status")}</th>
                  <th className="w-[13%] py-3 text-right font-normal">{t("Time")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-border hover:bg-surface">
                    <td className="truncate py-3.5 pr-4 text-white">
                      @{log.commenterName ?? log.commenterId.slice(0, 8)}
                    </td>
                    <td className="truncate py-3.5 pr-4" title={log.commentText}>
                      {log.commentText}
                    </td>
                    <td className="truncate py-3.5 pr-4 text-muted">{log.automation.name}</td>
                    <td className="truncate py-3.5 pr-4 text-muted">
                      @{log.instagramAccount.username}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="whitespace-nowrap py-3.5 text-right text-muted">
                      {formatTime(log.createdAt, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 pt-5">
              <button
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage(page - 1);
                }}
                className="btn"
              >
                {t("Previous")}
              </button>
              <span className="text-muted">
                {page} / {pagination.totalPages}
              </span>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => {
                  setLoading(true);
                  setPage(page + 1);
                }}
                className="btn"
              >
                {t("Next")}
              </button>
          </div>
        )}
      </div>
    </div>
  );
}
