import type { Locale } from "@/lib/i18n";

/** Short number for charts and tiles: 1284 -> 1,3K in Portuguese. */
export function formatCompact(value: number, locale: Locale): string {
  const short = (n: number) =>
    n.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (Math.abs(value) >= 1_000_000) return `${short(value / 1_000_000)}M`;
  if (Math.abs(value) >= 1_000) return `${short(value / 1_000)}K`;
  return Math.round(value).toLocaleString(locale);
}

export function formatPercent(ratio: number, locale: Locale): string {
  return `${(ratio * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}%`;
}
