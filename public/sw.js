// TripCouncil service worker: makes the app installable, loads it fast, and shows a
// friendly page when offline. Trip runs (/api/*) always go to the network.
const VERSION = "tripcouncil-v1";
const SHELL = [
  "/offline.html",
  "/styles.css",
  "/app.js",
  "/manifest.webmanifest",
  "/vendor/marked.esm.js",
  "/vendor/purify.es.mjs",
  "/vendor/fonts/fredoka-600.woff2",
  "/vendor/fonts/fredoka-700.woff2",
  "/vendor/fonts/nunito-400.woff2",
  "/vendor/fonts/nunito-700.woff2",
  "/icons/icon-192.png",
  "/icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  // Pages: always from the network, so a new deploy shows up at once. With no connection
  // the council can't research anything, so show the offline page instead.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/offline.html")));
    return;
  }

  // Scripts, styles, fonts and icons: answer from the cache, refresh it in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached ?? fresh;
    }),
  );
});
