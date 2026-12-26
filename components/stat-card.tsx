"use client";

import { useI18n } from "@/lib/i18n/provider";

/**
 * Stat
 *
 * One number under its name, with an optional trend.
 */

interface StatCardProps {
  label: string;
  value: string | number;
  trend?: string;
  trendUp?: boolean;
}

export default function StatCard({ label, value, trend, trendUp }: StatCardProps) {
  const { t } = useI18n();
  return (
    <div className="border-t border-border pt-3">
      <p className="truncate text-xs uppercase text-muted">{label}</p>
      <p className="figure mt-2 text-4xl">{value}</p>
      {trend && (
        <p className={`mt-1 text-xs ${trendUp ? "text-success" : "text-error"}`}>
          {trendUp ? t("Up") : t("Down")} {trend}
        </p>
      )}
    </div>
  );
}
