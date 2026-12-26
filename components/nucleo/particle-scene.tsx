"use client";

import { useEffect, useRef } from "react";
import type { SceneOptions } from "@/lib/nucleo/scene";

interface ParticleSceneProps extends SceneOptions {
  className?: string;
}

/**
 * Decorative particle cloud. It fills its own box, loads after the page and
 * leaves plain black behind when the device cannot draw it.
 */
export default function ParticleScene({
  className = "",
  ...options
}: ParticleSceneProps) {
  const ref = useRef<HTMLDivElement>(null);
  // The options only matter when the scene starts, so they are read once.
  const initial = useRef(options);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;
    void import("@/lib/nucleo/scene")
      .then(({ mountScene }) => {
        if (!cancelled) destroy = mountScene(host, initial.current)?.destroy;
      })
      .catch(() => {
        // The page works the same without the drawing.
      });
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
    />
  );
}
