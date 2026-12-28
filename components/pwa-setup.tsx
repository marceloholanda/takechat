"use client";

import { useEffect } from "react";
// Imported here so every page listens for the browser's install offer.
import "@/lib/pwa";

/** Turns on the service worker, which opens the app without a connection. */
export default function PwaSetup() {
  useEffect(() => {
    // In development it would hand out old files after an edit.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("[TakeChat] Service worker not registered:", error);
    });
  }, []);
  return null;
}
