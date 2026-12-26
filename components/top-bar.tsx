"use client";

/**
 * Top Bar
 *
 * Brand, main navigation and the connect button. The navigation shows only when
 * all of it fits; below that, phones use the bottom bar and everyone has the
 * full menu.
 */

import { BrandMark, Icon } from "@/components/nucleo/icons";
import { isCurrentPath, NAV_ITEMS } from "@/lib/navigation";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { usePathname } from "next/navigation";

// How many sections fit from 1024px, 1400px and 1640px.
function navVisibility(index: number): string {
  if (index < 4) return "flex";
  return index < 7 ? "hidden min-[1400px]:flex" : "hidden min-[1640px]:flex";
}

interface TopBarProps {
  onMenuClick: () => void;
  instagramUsername: string | null;
  instagramAccountCount: number;
}

export default function TopBar({
  onMenuClick,
  instagramUsername,
  instagramAccountCount,
}: TopBarProps) {
  const { t } = useI18n();
  const pathname = usePathname();

  return (
    <header
      className="sticky top-0 z-30 flex items-center justify-between gap-4 bg-background px-5 lg:px-6"
      // Installed to the home screen the app starts at the very top of the
      // display, so without this the brand sits under the clock and battery.
      // The inset is 0 in a browser tab and on desktop.
      style={{
        height: "var(--top-bar)",
        paddingTop: "env(safe-area-inset-top)",
      }}
    >
      <Link
        href="/dashboard"
        className="flex min-w-0 items-center gap-3 text-white"
      >
        <BrandMark size={38} />
        <span className="min-w-0">
          <span className="block text-lg font-medium uppercase leading-tight">
            TakeChat
          </span>
          <span className="block truncate text-xs leading-tight text-muted">
            {instagramAccountCount > 1
              ? t("{count} accounts", { count: instagramAccountCount })
              : instagramUsername
                ? `@${instagramUsername}`
                : t("Not connected")}
          </span>
        </span>
      </Link>

      <nav aria-label={t("Main navigation")} className="hidden lg:flex">
        {NAV_ITEMS.map((item, index) => {
          const active = isCurrentPath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`min-h-11 items-center whitespace-nowrap px-2.5 text-sm ${navVisibility(index)} ${active ? "text-accent" : "text-foreground hover:text-accent"}`}
            >
              {active ? `[${t(item.label)}]` : t(item.label)}
            </Link>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        <a
          href="/api/instagram/connect"
          aria-label={t("Connect another Instagram account")}
          className="btn"
        >
          <span className="sm:hidden">{t("Connect")}</span>
          <span className="hidden sm:inline">{t("Connect Instagram")}</span>
        </a>
        <button
          type="button"
          onClick={onMenuClick}
          aria-label={t("Open menu")}
          aria-haspopup="dialog"
          className="hidden h-11 w-11 place-items-center border border-border-hover text-white hover:border-primary lg:grid"
        >
          <Icon name="menu" />
        </button>
      </div>
    </header>
  );
}
