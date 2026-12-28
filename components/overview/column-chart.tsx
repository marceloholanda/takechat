"use client";

import type { ColumnsHandle } from "@/lib/nucleo/columns";
import { useEffect, useRef, useState } from "react";

interface ColumnChartProps {
  values: number[];
  names: string[];
  selected: number;
  onSelect: (index: number) => void;
  /** Text shown above the selected column. */
  label: string;
  /** Name of the chart for screen readers. */
  title: string;
  /** Marks along the bottom, by column. */
  ticks: Array<{ index: number; text: string }>;
}

/**
 * One column per value. The drawing is WebGL; the control under it is a real
 * slider, so arrow keys and screen readers can go through the columns too.
 */
export default function ColumnChart({
  values,
  names,
  selected,
  onSelect,
  label,
  title,
  ticks,
}: ColumnChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const handle = useRef<ColumnsHandle | null>(null);
  const latest = useRef({ values, selected, onSelect });
  const [plain, setPlain] = useState(false);
  const count = values.length;
  // Values that changed the last time the drawing was told about them.
  const signature = values.join(",");

  useEffect(() => {
    latest.current = { values, selected, onSelect };
  });

  useEffect(() => {
    const element = host.current;
    if (!element || count === 0) return;
    let cancelled = false;
    void import("@/lib/nucleo/columns")
      .then(({ mountColumns }) => {
        if (cancelled) return;
        handle.current = mountColumns(element, {
          values: latest.current.values,
          selected: latest.current.selected,
          label: tag.current,
          onPick: (index) => latest.current.onSelect(index),
        });
        if (!handle.current) setPlain(true);
      })
      .catch(() => {
        if (!cancelled) setPlain(true);
      });
    return () => {
      cancelled = true;
      handle.current?.destroy();
      handle.current = null;
    };
  }, [count]);

  useEffect(() => {
    handle.current?.setValues(latest.current.values);
  }, [signature]);

  useEffect(() => {
    handle.current?.setSelected(selected);
  }, [selected]);

  const max = Math.max(...values, 1);
  // The columns take the middle 90% of the drawing.
  const center = (index: number) => 5 + (90 * (index + 0.5)) / count;

  return (
    <div>
      {plain ? (
        <div className="flex h-[300px] items-end gap-px px-[5%] sm:gap-1 lg:h-[420px]">
          {values.map((value, index) => (
            <button
              key={index}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => onSelect(index)}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className={`dots block min-h-[7px] w-full ${index === selected ? "bg-white" : "bg-accent"}`}
                style={{ height: `${(value / max) * 100}%` }}
              />
            </button>
          ))}
        </div>
      ) : (
        <div
          ref={host}
          // pan-y: a sideways drag goes through the columns and the page still
          // scrolls up and down.
          className="relative h-[300px] cursor-pointer touch-pan-y select-none overflow-hidden lg:h-[420px]"
        >
          <span
            ref={tag}
            aria-hidden="true"
            className="figure pointer-events-none absolute left-0 top-0 z-10 bg-background/80 px-1.5 py-0.5 text-2xl opacity-0"
          >
            {label}
          </span>
        </div>
      )}
      <input
        type="range"
        min={0}
        max={count - 1}
        value={selected}
        onChange={(event) => onSelect(Number(event.target.value))}
        aria-label={title}
        aria-valuetext={`${names[selected]}: ${label}`}
        className="post-slider"
        // Keeps the handle (28px wide) right under the selected column.
        style={{
          width: `calc(${100 - 2 * center(0)}% + 28px)`,
          marginInline: `calc(${center(0)}% - 14px)`,
        }}
      />
      <div aria-hidden="true" className="relative h-5 text-xs text-muted">
        {ticks.map(({ index, text }) => (
          <span
            key={index}
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${center(index)}%` }}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}
