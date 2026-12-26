/**
 * Small pieces shared by every screen: bracketed headings, dotted rows, filter
 * chips and the loading blocks.
 */

import type { ReactNode } from "react";

/** `[Heading]` in the accent color. The brackets are drawn by CSS. */
export function Bracket({
  as: Tag = "h2",
  className = "",
  children,
}: {
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  children: ReactNode;
}) {
  return <Tag className={`bracket ${className}`}>{children}</Tag>;
}

/** Name on the left, value on the right, dots between them. */
export function Leader({
  label,
  value,
  className = "",
}: {
  label: ReactNode;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-baseline gap-2.5 ${className}`}>
      <dt className="min-w-0 truncate uppercase">{label}</dt>
      <span aria-hidden="true" className="min-w-4 flex-1 border-b border-dotted border-zinc-600" />
      <dd className="shrink-0 font-medium text-white">{value}</dd>
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`chip ${active ? "chip-on" : ""}`}
    >
      {children}
    </button>
  );
}

/** Page heading: bracketed title, a line of context and the page's actions. */
export function PageHead({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="page-title">{title}</h1>
        {description && (
          <p className="mt-3 text-sm text-muted">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-end gap-2">{actions}</div>
      )}
    </header>
  );
}

/** Block of dots with a light passing over it, in the shape of what will load. */
export function DotBlock({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`dots-loading ${className}`} />;
}

/** `[Loading]` line that says what is being fetched. */
export function LoadingLabel({
  title,
  detail,
  className = "",
}: {
  title: ReactNode;
  detail?: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={`text-sm uppercase ${className}`}>
      <p className="bracket loading-ticks">{title}</p>
      {detail && <p className="mt-1 text-muted">{detail}</p>}
    </div>
  );
}

/** On/off switch. `label` is read by screen readers. */
export function Toggle({
  on,
  onToggle,
  label,
}: {
  on: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      // The switch is 28px tall; the padding makes it easy to hit with a thumb.
      className="-my-2 inline-flex h-11 shrink-0 items-center"
    >
      <span
        className={`relative block h-7 w-[52px] border transition-colors ${
          on ? "border-accent bg-accent" : "border-border-hover bg-surface"
        }`}
      >
        <span
          className={`absolute top-[3px] h-5 w-5 transition-[left] ${
            on ? "left-[27px] bg-ink" : "left-[3px] bg-zinc-500"
          }`}
        />
      </span>
    </button>
  );
}
