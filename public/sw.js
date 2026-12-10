/**
 * Futgrup service worker. Shows push notifications and opens the right page
 * when one is tapped. No offline caching on purpose: pages are per-user and
 * always fresh (see the PWA notes in README).
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Futgrup", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      // Same tag = the newer notification replaces the older one (e.g. two notices for one match)…
      tag: data.tag,
      // …and still alerts: without this, a replacement is silent!
      renotify: Boolean(data.tag),
      lang: "es",
      data: { url: data.url || "/inicio" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only ever open our own pages.
  const target = new URL(event.notification.data?.url || "/inicio", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : new URL("/inicio", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => w.url === url) ?? windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        if (open.url !== url && "navigate" in open) await open.navigate(url);
        return open.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});
