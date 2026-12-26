"use client";

/** Phone navigation: the four most used places and the full menu. */

import { Icon, type IconName } from "@/components/nucleo/icons";
import { isCurrentPath } from "@/lib/navigation";
import type { StaticMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: ReadonlyArray<{
  label: StaticMessageKey;
  href: string;
  icon: IconName;
}> = [
  { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
  { label: "Inbox", href: "/inbox", icon: "inbox" },
  { label: "New Campaign", href: "/campaigns/new", icon: "plus" },
  { label: "Campaigns", href: "/campaigns", icon: "campaigns" },
];

const cell = "grid h-full place-items-center";

export default function BottomNav({ onMenuClick }: { onMenuClick: () => void }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const creating = pathname === "/campaigns/new";

  return (
    <nav
      aria-label={t("Main navigation")}
      className="sticky bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background lg:hidden"
      style={{
        height: "var(--bottom-bar)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {ITEMS.map((item) => {
        const active =
          item.href === "/campaigns"
            ? !creating && isCurrentPath(pathname, item.href)
            : isCurrentPath(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={t(item.label)}
            aria-current={active ? "page" : undefined}
            className={`${cell} ${active ? "bg-primary text-ink" : "text-foreground"}`}
          >
            <Icon name={item.icon} />
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={t("Open menu")}
        aria-haspopup="dialog"
        className={`${cell} text-foreground`}
      >
        <Icon name="menu" />
      </button>
    </nav>
  );
}
