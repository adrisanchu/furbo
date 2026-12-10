"use client";

/**
 * Chrome fires `beforeinstallprompt` once, early in the page load, often
 * before lazily loaded components mount. This module is imported by the root
 * layout's <ServiceWorker />, so it starts listening as soon as the app's
 * script runs; the install card reads the captured event from here.
 */

/** Chrome/Android's install event (not in the DOM typings yet). */
export type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own card instead of the mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

export function getInstallEvent() {
  return deferred;
}

export function clearInstallEvent() {
  deferred = null;
}

/** Calls `listener` when the install event arrives or the app gets installed. */
export function onInstallEvent(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
