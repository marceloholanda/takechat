"use client";

import { useI18n } from "@/lib/i18n/provider";
import { useEffect } from "react";

/** Keeps the navigation on screen when a single section fails. */
export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="max-w-2xl pt-10">
      <h1 className="page-title">{t("Something went wrong")}</h1>
      <p className="mt-3 text-muted">
        {t("This screen could not be loaded. Your campaigns are not affected.")}
      </p>
      <button type="button" onClick={() => retry()} className="btn btn-primary mt-6">
        {t("Try again")}
      </button>
    </div>
  );
}
