"use client";

import StatusScreen from "@/components/status-screen";
import { useEffect } from "react";

export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      title="Something went wrong"
      description="This screen could not be loaded. Your campaigns are not affected."
      onRetry={() => retry()}
    />
  );
}
