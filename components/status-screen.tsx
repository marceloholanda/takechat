"use client";

import ParticleScene from "@/components/nucleo/particle-scene";
import { createI18n, type Locale, type StaticMessageKey } from "@/lib/i18n";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";

const noSubscription = () => () => {};

// These screens sit above the localized layouts, so the language comes from the
// browser. The saved choice lives in a cookie that only the server can read.
function browserLocale(): Locale {
  const language = window.navigator.language.toLowerCase();
  if (language.startsWith("pt")) return "pt-BR";
  if (language.startsWith("ru")) return "ru";
  return language.startsWith("zh") ? "zh-TW" : "en";
}

/** Full-page message for a missing page or an unexpected error. */
export default function StatusScreen({
  code,
  title,
  description,
  onRetry,
}: {
  code?: string;
  title: StaticMessageKey;
  description: StaticMessageKey;
  onRetry?: () => void;
}) {
  const locale = useSyncExternalStore(noSubscription, browserLocale, () => "pt-BR" as const);
  const { t } = useMemo(() => createI18n(locale), [locale]);

  return (
    <main lang={locale} className="relative min-h-dvh overflow-hidden px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[52vh] lg:px-6">
      <ParticleScene
        shapes={["bubble", "ring"]}
        fit={0.8}
        className="absolute inset-x-0 top-0 h-[54vh] [mask-image:linear-gradient(transparent,#000_8%,#000_80%,transparent)]"
      />
      <div className="over-scene relative">
        {code && <p className="bracket">{code}</p>}
        <h1 className="page-title mt-2">{t(title)}</h1>
        <p className="mt-3 max-w-xl text-muted">{t(description)}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {onRetry && (
            <button type="button" onClick={onRetry} className="btn btn-primary">
              {t("Try again")}
            </button>
          )}
          <Link href="/dashboard" className={`btn ${onRetry ? "" : "btn-primary"}`}>
            {t("Back to dashboard")}
          </Link>
        </div>
      </div>
    </main>
  );
}
