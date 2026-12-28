"use client";

import { useI18n } from "@/lib/i18n/provider";
import { installOption, promptInstall, subscribeToInstall } from "@/lib/pwa";
import { useSyncExternalStore } from "react";

/** Offers to put TakeChat on the home screen, when this device can. */
export default function InstallApp() {
  const { t } = useI18n();
  const option = useSyncExternalStore(subscribeToInstall, installOption, () => null);

  if (option === "prompt") {
    return (
      <button type="button" onClick={() => void promptInstall()} className="btn w-full">
        {t("Install app")}
      </button>
    );
  }
  if (option === "ios") {
    return (
      <details className="group">
        <summary className="btn w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          {t("Install app")}
        </summary>
        <ol className="mt-4 list-inside list-decimal space-y-2 text-foreground marker:text-accent">
          <li>{t("In Safari, tap Share. If you do not see it, tap the three dots first.")}</li>
          <li>{t("Choose Add to Home Screen.")}</li>
          <li>{t("Tap Add and open TakeChat from its new icon.")}</li>
        </ol>
        <p className="mt-3 text-xs text-muted">
          {t("The first time, the app may ask for your email and code again.")}
        </p>
      </details>
    );
  }
  return null;
}
