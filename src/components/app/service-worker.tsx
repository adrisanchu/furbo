"use client";

import { useEffect } from "react";
// Imported for its side effect: start catching Chrome's install event early.
import "./install-event";

/**
 * Registers `public/sw.js` (push notifications; no offline caching). Makes the
 * app installable together with the manifest. Renders nothing.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((err) => console.warn("[sw] registration failed:", err));
  }, []);
  return null;
}
