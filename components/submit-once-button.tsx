"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Submit button for a plain form POST. It locks on the first submit, so a double
 * tap or Enter followed by a tap does not send the form twice.
 */
export function SubmitOnceButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const lock = () => setSubmitted(true);
    // Going back can restore the page as it was left, with the button locked.
    const unlock = () => setSubmitted(false);
    form.addEventListener("submit", lock);
    window.addEventListener("pageshow", unlock);
    return () => {
      form.removeEventListener("submit", lock);
      window.removeEventListener("pageshow", unlock);
    };
  }, []);

  return (
    <button
      ref={ref}
      type="submit"
      disabled={submitted}
      aria-busy={submitted}
      className={className}
    >
      {children}
    </button>
  );
}
