"use client";

import { DotBlock, LoadingLabel } from "@/components/nucleo/ui";
import { useI18n } from "@/lib/i18n/provider";

export default function DashboardLoading() {
  const { t } = useI18n();
  return (
    <div className="space-y-8">
      <LoadingLabel title={t("Loading")} />
      <DotBlock className="h-[49px] w-72 max-w-full" />
      <DotBlock className="h-[210px]" />
    </div>
  );
}
