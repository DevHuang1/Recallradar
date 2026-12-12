const CACHE_NAME = "recallradar-asean-v107";
const PRECACHE = [
  "/",
  "/index.html",
  "/recall.html",
  "/style.css",
  "/app.js",
  "/ui.js",
  "/manifest.json",
  "/about.html",
  "/sources/",
  "/passport.html",
  "/icons/logo.png",
  "/icons/favicon-32.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("recallradar-asean-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.pathname.startsWith("/api/admin")) return;

  const networkFirst = async () => {
    try {
      const res = await fetch(event.request);
      const copy = res.clone();
      const cache = await caches.open(CACHE_NAME);
      cache.put(event.request, copy);
      return res;
    } catch {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      if (event.request.mode === "navigate") return caches.match("/recall.html");
      return Response.error();
    }
  };

  if (url.pathname === "/api/meta" || url.pathname === "/api/recalls") {
    event.respondWith(networkFirst());
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached ||
      fetch(event.request).then((res) => {
        if (res.ok && url.origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
    )
  );
});
