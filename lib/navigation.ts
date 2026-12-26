import type { StaticMessageKey } from "@/lib/i18n";

export const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Overview", href: "/overview" },
  { label: "Inbox", href: "/inbox" },
  { label: "Campaigns", href: "/campaigns" },
  { label: "Offer calendar", href: "/calendario" },
  { label: "DM Logs", href: "/logs" },
  { label: "Settings", href: "/settings" },
  { label: "API & MCP", href: "/integrations" },
  { label: "Diagnostics", href: "/diagnostics" },
] as const satisfies ReadonlyArray<{ label: StaticMessageKey; href: string }>;

export function isCurrentPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
