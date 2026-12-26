/** Line icons for the navigation. Decorative: the link carries the name. */

const PATHS = {
  dashboard: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  inbox: "M4 5h16v11h-8l-5 4v-4H4z",
  plus: "M12 5v14M5 12h14",
  campaigns: "M4 10v4h3l8 5V5L7 10zM19 9v6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" fill="none">
      <path
        d="M9 6h22a5 5 0 015 5v14a5 5 0 01-5 5H20l-9 7v-7H9a5 5 0 01-5-5V11a5 5 0 015-5z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M20 11l1.6 5.4L27 18l-5.4 1.6L20 25l-1.6-5.4L13 18l5.4-1.6z"
        fill="currentColor"
      />
    </svg>
  );
}
