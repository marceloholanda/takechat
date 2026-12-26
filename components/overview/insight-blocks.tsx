"use client";

/** Smaller blocks of the Overview page: best times, interactions and groups. */

import { Bracket } from "@/components/nucleo/ui";
import { formatCompact, formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import {
  bestSlots,
  HOURS_PER_SLOT,
  hundredDots,
  SLOTS_PER_DAY,
  timeSlots,
  type InsightPost,
  type PostGroup,
} from "@/lib/overview-insights";
import type { ReactNode } from "react";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const slotName = (slot: number) =>
  `${slot * HOURS_PER_SLOT}h–${(slot + 1) * HOURS_PER_SLOT}h`;

function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 border-t border-border pt-4">
      <Bracket>{title}</Bracket>
      {children}
    </section>
  );
}

export function BestTimes({ posts }: { posts: InsightPost[] }) {
  const { t, label, locale } = useI18n();
  const { metric, slots } = timeSlots(posts);
  const best = bestSlots(slots);
  const max = Math.max(...slots.map((slot) => slot.average), 1);
  const find = (weekday: number, slot: number) =>
    slots.find((item) => item.weekday === weekday && item.slot === slot);

  return (
    <Block title={t("Best time to post")}>
      <p className="mt-1 text-muted">
        {metric === "reach"
          ? t("Average reach by weekday and time, in your time zone.")
          : t("Average interactions by weekday and time, in your time zone.")}
      </p>
      {best.length > 0 ? (
        <ol className="mt-5">
          {best.map((slot, index) => (
            <li
              key={`${slot.weekday}-${slot.slot}`}
              className={`flex items-baseline justify-between gap-4 ${
                index === 0 ? "mb-3" : "border-t border-border py-2"
              }`}
            >
              <span className={index === 0 ? "figure text-3xl sm:text-4xl" : "text-white"}>
                {label(WEEKDAYS[slot.weekday])} {slotName(slot.slot)}
              </span>
              <span className="shrink-0 text-right text-muted">
                {formatCompact(slot.average, locale)} · {t("{count} posts", { count: slot.posts })}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-5 text-white">{t("Not enough posts at the same time yet.")}</p>
      )}
      <table className="mt-5 w-full table-fixed border-collapse text-center text-xs">
        <thead>
          <tr>
            <th className="w-12" aria-hidden="true" />
            {WEEKDAYS.map((day) => (
              <th key={day} scope="col" className="pb-2 font-normal text-muted">
                {label(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: SLOTS_PER_DAY }, (_, slot) => (
            <tr key={slot}>
              <th scope="row" className="pr-2 text-right font-normal normal-case text-muted">
                {slot * HOURS_PER_SLOT}h
              </th>
              {WEEKDAYS.map((day, weekday) => {
                const cell = find(weekday, slot);
                const isBest = best[0]?.weekday === weekday && best[0]?.slot === slot;
                const size = cell ? 6 + Math.sqrt(cell.average / max) * 28 : 3;
                const name = cell
                  ? `${label(day)} ${slotName(slot)}: ${formatCompact(cell.average, locale)}, ${t(cell.posts === 1 ? "{count} post" : "{count} posts", { count: cell.posts })}`
                  : undefined;
                return (
                  <td key={day} title={name} className="h-[38px] p-0">
                    <span className="grid h-full place-items-center">
                      <span
                        aria-hidden="true"
                        className={`grow-dot block rounded-full ${
                          isBest ? "bg-white" : cell ? "bg-accent" : "bg-border-hover"
                        } ${cell && cell.posts === 1 ? "opacity-45" : ""}`}
                        style={{
                          width: size,
                          height: size,
                          animationDelay: `${(slot + weekday) * 0.04}s`,
                        }}
                      />
                    </span>
                    {name && <span className="sr-only">{name}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted">
        {t("Bigger dots did better. Faded dots are a single post, so they are not counted as a good time.")}
      </p>
    </Block>
  );
}

const DOT_COLORS = ["bg-accent", "bg-primary", "bg-[#7c62c9]", "bg-[#6b6685]"];

export function InteractionDots({
  items,
}: {
  items: Array<{ name: string; value: number }>;
}) {
  const { t, locale } = useI18n();
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const dots = hundredDots(items.map((item) => item.value));
  const colors = dots.flatMap((count, index) =>
    Array.from({ length: count }, () => DOT_COLORS[index])
  );

  return (
    <Block title={t("Out of every 100 interactions")}>
      {total === 0 ? (
        <p className="mt-5 text-muted">{t("No interactions recorded yet")}</p>
      ) : (
        <div className="mt-5 grid items-center gap-6 min-[420px]:grid-cols-[190px_1fr]">
          <div aria-hidden="true" className="grid w-[190px] grid-cols-10 gap-[7px]">
            {colors.map((color, index) => (
              <span
                key={index}
                className={`grow-dot aspect-square rounded-full ${color}`}
                style={{ animationDelay: `${index * 0.008}s` }}
              />
            ))}
          </div>
          <dl>
            {items.map((item, index) => (
              <div
                key={item.name}
                className="grid grid-cols-[auto_1fr_auto] items-baseline gap-3 border-t border-border py-2 first:border-0"
              >
                <span aria-hidden="true" className={`h-2.5 w-2.5 self-center rounded-full ${DOT_COLORS[index]}`} />
                <dt className="truncate uppercase">{item.name}</dt>
                <dd className="text-right">
                  <span className="figure text-2xl">{dots[index]}</span>
                  <span className="ml-3 inline-block w-14 text-xs text-muted">
                    {formatCompact(item.value, locale)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Block>
  );
}

export function GroupBars({
  title,
  groups,
  nameOf,
  usesReach,
}: {
  title: string;
  groups: PostGroup[];
  nameOf: (key: string) => ReactNode;
  usesReach: boolean;
}) {
  const { t, locale } = useI18n();
  const max = Math.max(...groups.map((group) => group.average), 1);
  return (
    <Block title={title}>
      <p className="mt-1 text-muted">
        {usesReach ? t("Average reach per post") : t("Average interactions per post")}
      </p>
      <ul className="mt-5 space-y-5">
        {groups.map((group, index) => (
          <li key={group.key}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="truncate text-white">{nameOf(group.key)}</span>
              <span className="figure text-2xl">{formatCompact(group.average, locale)}</span>
            </div>
            <span
              className={`dots reveal mt-1.5 block h-[14px] min-w-[7px] ${index === 0 ? "bg-accent" : "bg-zinc-500"}`}
              style={{ width: `${(group.average / max) * 100}%`, animationDelay: `${index * 0.1}s` }}
            />
            <p className="mt-1.5 text-xs text-muted">
              {t(group.posts === 1 ? "{count} post" : "{count} posts", { count: group.posts })}
              {group.engagement !== null &&
                ` · ${formatPercent(group.engagement, locale)} ${t("engagement")}`}
            </p>
          </li>
        ))}
      </ul>
    </Block>
  );
}
