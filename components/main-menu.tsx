"use client";

/** Full-screen menu with every section, the install offer, the language and the workspace. */

import InstallApp from "@/components/install-app";
import LanguageSwitcher from "@/components/language-switcher";
import { Icon } from "@/components/nucleo/icons";
import { isCurrentPath, NAV_ITEMS } from "@/lib/navigation";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Ref } from "react";

export default function MainMenu({
  ref,
  workspaceName,
}: {
  ref: Ref<HTMLDialogElement>;
  workspaceName: string;
}) {
  const { t } = useI18n();
  const pathname = usePathname();

  return (
    <dialog
      ref={ref}
      aria-label={t("Menu")}
      // Following a link or tapping outside the content closes the menu.
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target === event.currentTarget || target.closest("a")) {
          event.currentTarget.close();
        }
      }}
      className="menu-dialog m-0 h-dvh max-h-none w-full max-w-none bg-background text-foreground backdrop:bg-black/70 sm:ml-auto sm:w-[430px] sm:border-l sm:border-border"
    >
      <div
        className="flex min-h-full flex-col px-5 pb-8"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div
          className="flex shrink-0 items-center justify-between"
          style={{ height: "4.75rem" }}
        >
          <p className="bracket">{t("Menu")}</p>
          <form method="dialog">
            <button
              aria-label={t("Close menu")}
              className="grid h-11 w-11 place-items-center border border-border-hover text-white"
            >
              <Icon name="close" />
            </button>
          </form>
        </div>

        <nav aria-label={t("Main navigation")} className="border-t border-border">
          {NAV_ITEMS.map((item, index) => {
            const active = isCurrentPath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 items-center gap-5 border-b border-border text-xl font-light tracking-tight ${
                  active ? "text-accent" : "text-white hover:text-accent"
                }`}
              >
                <span aria-hidden="true" className="w-6 text-xs tracking-normal text-zinc-500">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {t(item.label)}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-5 pt-8">
          <InstallApp />
          <LanguageSwitcher />
          <div>
            <p className="truncate text-white">{workspaceName}</p>
            <p className="text-xs text-muted">{t("Instagram comment automation")}</p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
