"use client";

import { useState } from "react";

/**
 * Post cover. Instagram's image links expire, so when one no longer loads a
 * grid of dots takes its place instead of a broken image.
 */
export default function PostThumb({
  src,
  className = "",
}: {
  src: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return <span aria-hidden="true" className={`dots block bg-border-hover ${className}`} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={`block border border-border object-cover ${className}`}
    />
  );
}
