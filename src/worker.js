/* global cacheName, assets */
import { database } from "./lib/local";
import { CacheFirst } from "serwist";
const staticFiles = new CacheFirst({ cacheName });
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(assets))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("kitna-") && k !== cacheName) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    e.request.method !== "GET" ||
    u.pathname.startsWith("/api/") ||
    u.pathname.startsWith("/downloads/") ||
    u.pathname.startsWith("/.well-known/")
  )
    return;
  if (e.request.mode === "navigate") {
    e.respondWith(
      caches
        .open(cacheName)
        .then(async (c) => (await c.match("/")) || fetch("/")),
    );
    return;
  }
  if (assets.includes(u.pathname))
    e.respondWith(
      staticFiles.handle({
        event: e,
        request: new Request(new URL(u.pathname, location.origin)),
      }),
    );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("sync", (e) => {
  if (/^ledger-[0-9a-f]{24}$/.test(e.tag))
    e.waitUntil(
      (async () => {
        const store = database(e.tag.slice(7));
        try {
          await store.sync();
        } catch (err) {
          if (
            !String(err).includes("Login required") &&
            !String(err).includes("Sync forbidden")
          )
            throw err;
        } finally {
          store.db.close();
        }
      })(),
    );
});
self.addEventListener("push", (event) =>
  event.waitUntil(
    self.registration.showNotification("kitna-re", {
      body: event.data?.text(),
      icon: "/192.png",
    }),
  ),
);
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/notifications"));
});
