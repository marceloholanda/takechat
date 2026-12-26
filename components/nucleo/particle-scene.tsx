"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneOptions } from "@/lib/nucleo/scene";

interface ParticleSceneProps extends SceneOptions {
  className?: string;
}

/**
 * Decorative particle cloud. It fills its own box and loads after the page. A
 * still picture takes its place when the device cannot draw it.
 */
export default function ParticleScene({
  className = "",
  ...options
}: ParticleSceneProps) {
  const ref = useRef<HTMLDivElement>(null);
  // The options only matter when the scene starts, so they are read once.
  const initial = useRef(options);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;
    void import("@/lib/nucleo/scene")
      .then(({ mountScene }) => {
        if (cancelled) return;
        destroy = mountScene(host, initial.current)?.destroy;
        if (!destroy) setStill(true);
      })
      .catch(() => {
        if (!cancelled) setStill(true);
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
    >
      {still && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/icon-512.png" alt="" className="mx-auto h-full max-h-[420px] w-auto object-contain opacity-80" />
      )}
    </div>
  );
}
