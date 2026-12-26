"use client";

/**
 * Followers Over Time
 *
 * Follower total per day and how many came or left each day. Deliberately
 * separate from the numbers above it: those sum the selected posts, while this
 * is an account-level total that ignores the post range.
 *
 * History depth is limited by what has been snapshotted — Instagram only serves
 * ~30 days of account insights, so earlier days exist only if this instance was
 * already running then.
 */

import { formatCompact } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useId, useRef, useState } from "react";

export interface FollowerChartPoint {
  date: string;
  followers: number;
  delta: number | null;
}

const LINE_HEIGHT = 210;
const GAIN_HEIGHT = 63;
const LEFT = 52;
const TICKS = 4;

function formatDay(iso: string, locale: Locale): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatSigned(n: number, locale: Locale): string {
  return `${n > 0 ? "+" : ""}${n.toLocaleString(locale)}`;
}

function Drawing({ data }: { data: FollowerChartPoint[] }) {
  const { t, locale } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const id = useId();

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const values = data.map((point) => point.followers);
  // Followers rarely start near zero, so a zero baseline would flatten the line
  // into a straight edge. The daily gains below do start at zero.
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = Math.max((high - low) * 0.12, 1);
  const min = low - pad;
  const max = high + pad;
  const plot = Math.max(width - LEFT - 8, 1);
  const x = (index: number) => LEFT + (index / (data.length - 1)) * plot;
  const y = (value: number) => (1 - (value - min) / (max - min)) * LINE_HEIGHT;
  const line = data.map((point, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(point.followers).toFixed(1)}`).join("");
  const area = `${line}L${x(data.length - 1)} ${LINE_HEIGHT}L${LEFT} ${LINE_HEIGHT}Z`;
  const gains = data.map((point) => point.delta ?? 0);
  const maxGain = Math.max(...gains.map(Math.abs), 1);
  const hasLoss = gains.some((gain) => gain < 0);
  const zero = hasLoss ? GAIN_HEIGHT / 2 : GAIN_HEIGHT;
  const barWidth = Math.max(Math.min((plot / data.length) * 0.6, 14), 2);
  const current = data[active ?? data.length - 1];
  const at = active ?? data.length - 1;
  const labels = [0, Math.floor((data.length - 1) / 2), data.length - 1];

  function follow(clientX: number) {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = (clientX - rect.left - LEFT) / plot;
    setActive(Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1)))));
  }

  return (
    <div>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-4">
        <span className="figure text-4xl">{current.followers.toLocaleString(locale)}</span>
        <span className="text-muted">{formatDay(current.date, locale)}</span>
        {current.delta !== null && (
          <span className={current.delta < 0 ? "text-error" : "text-success"}>
            {formatSigned(current.delta, locale)} {t("that day")}
          </span>
        )}
      </p>
      <div
        ref={box}
        className="reveal mt-4 cursor-crosshair touch-pan-y"
        onPointerDown={(event) => follow(event.clientX)}
        onPointerMove={(event) => follow(event.clientX)}
        onPointerLeave={() => setActive(null)}
      >
        {width > 0 && (
          <svg
            aria-hidden="true"
            width={width}
            height={LINE_HEIGHT + GAIN_HEIGHT + 58}
            className="block text-xs"
          >
            <defs>
              <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse">
                <circle cx="3.5" cy="3.5" r="1.3" fill="var(--color-accent)" />
              </pattern>
            </defs>
            {Array.from({ length: TICKS }, (_, i) => {
              const value = low + ((high - low) * i) / (TICKS - 1);
              return (
                <g key={i}>
                  <line x1={LEFT} x2={width} y1={y(value)} y2={y(value)} stroke="var(--color-border)" strokeDasharray="1 6" strokeLinecap="round" />
                  <text x={LEFT - 10} y={y(value) + 4} textAnchor="end" fill="var(--color-muted)">
                    {formatCompact(value, locale)}
                  </text>
                </g>
              );
            })}
            <path d={area} fill={`url(#${id})`} opacity="0.55" />
            <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth="2" />
            <line x1={x(at)} x2={x(at)} y1="0" y2={LINE_HEIGHT + GAIN_HEIGHT + 30} stroke="var(--color-border-hover)" />
            <circle cx={x(at)} cy={y(current.followers)} r="5" fill="#ffffff" stroke="#000000" strokeWidth="2" />
            <g transform={`translate(0 ${LINE_HEIGHT + 30})`}>
              <line x1={LEFT} x2={width} y1={zero} y2={zero} stroke="var(--color-border-hover)" />
              <text x={LEFT - 10} y="10" textAnchor="end" fill="var(--color-muted)">
                {formatSigned(maxGain, locale)}
              </text>
              {gains.map((gain, i) => {
                const size = (Math.abs(gain) / maxGain) * (hasLoss ? GAIN_HEIGHT / 2 : GAIN_HEIGHT);
                return (
                  <rect
                    key={data[i].date}
                    x={x(i) - barWidth / 2}
                    y={gain < 0 ? zero : zero - size}
                    width={barWidth}
                    height={size}
                    fill={i === at ? "#ffffff" : gain < 0 ? "var(--color-error)" : "var(--color-accent)"}
                    opacity={i === at ? 1 : 0.7}
                  />
                );
              })}
            </g>
            {labels.map((index, i) => (
              <text
                key={i}
                x={x(index)}
                y={LINE_HEIGHT + GAIN_HEIGHT + 52}
                textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}
                fill="var(--color-muted)"
              >
                {formatDay(data[index].date, locale)}
              </text>
            ))}
          </svg>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        {t("Line: total followers. Bars: how many you gained or lost each day.")}
      </p>
    </div>
  );
}

export default function FollowerChart({
  data,
  followers,
}: {
  data: FollowerChartPoint[];
  followers: number | null;
}) {
  const { t, locale } = useI18n();
  const [showTable, setShowTable] = useState(false);

  const current = followers ?? data.at(-1)?.followers ?? null;

  // Net change across the whole visible window, shown once in the header rather
  // than labelling every point.
  const net =
    data.length > 1 ? data[data.length - 1].followers - data[0].followers : null;

  return (
    <section className="border-t border-border pt-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="bracket">{t("Followers over time")}</h2>
          <p className="mt-1 text-muted">
            {current === null
              ? t("Follower count unavailable")
              : t("{count} now", { count: current.toLocaleString(locale) })}
            {net !== null && (
              <>
                {" · "}
                <span className={net >= 0 ? "text-success" : "text-error"}>
                  {formatSigned(net, locale)}
                </span>{" "}
                {t("over {count} days", { count: data.length })}
              </>
            )}
          </p>
        </div>
        {data.length > 1 && (
          <button type="button" onClick={() => setShowTable((v) => !v)} className="btn">
            {showTable ? t("Show chart") : t("Show table")}
          </button>
        )}
      </div>

      {data.length < 2 ? (
        <div className="mt-6 border border-border bg-surface p-6">
          <p className="text-white">{t("Collecting follower history")}</p>
          <p className="mt-1 text-muted">
            {data.length === 0
              ? t("No snapshots recorded yet.")
              : t("One day recorded so far.")}{" "}
            {t("A point is added daily — the chart appears once there are at least two.")}
          </p>
        </div>
      ) : showTable ? (
        <div className="mt-4 max-h-80 overflow-y-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-4 font-normal">{t("Date")}</th>
                <th className="px-3 py-2 text-right font-normal">{t("Followers")}</th>
                <th className="py-2 pl-3 text-right font-normal">{t("Change")}</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((p) => (
                <tr key={p.date} className="border-b border-border last:border-0">
                  <td className="py-2 pr-4 text-white">{formatDay(p.date, locale)}</td>
                  <td className="px-3 py-2 text-right">{p.followers.toLocaleString(locale)}</td>
                  <td className="py-2 pl-3 text-right text-muted">
                    {p.delta === null ? "—" : formatSigned(p.delta, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Drawing data={data} />
      )}
    </section>
  );
}
