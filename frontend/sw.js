const CACHE = "recallradar-v68";
// Precache only the boot shell. Lazy modules, locale dictionaries, secondary
// pages and large icons are cached on demand by cacheFirst() below.
const ASSETS = [
  "/recall.html",
  "/manifest.json",
  "/css/tokens.css",
  "/css/base.css",
  "/css/components.css",
  "/css/app.css",
  "/js/motion.js",
  "/js/i18n.js",
  "/js/app.js",
  "/js/app-storage.mjs",
  "/js/app-prefs.mjs",
  "/js/app-format.mjs",
  "/js/app-api.mjs",
  "/js/app-speech.mjs",
  "/assets/logo.png",
  "/assets/icons.svg",
  "/assets/hero.svg",
  "/assets/categories.svg",
  "/assets/sketches.svg",
  "/status/offline.html",
  "/icons/favicon-32.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("recallradar-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// A synthetic 503 keeps respondWith() valid when both the network and the cache
// miss, so the page handles it like any unavailable API instead of throwing a
// ServiceWorker error in the console.
const unavailable = (request) => {
  if (request.mode === "navigate") {
    return new Response("You are offline. Reconnect to the internet and try again.", {
      status: 503,
      statusText: "Service Unavailable",
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  return new Response(JSON.stringify({ error: "The service is unavailable right now.", code: "unavailable" }), {
    status: 503,
    statusText: "Service Unavailable",
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
};

const networkFirst = async (request, fallback) => {
  try {
    const res = await fetch(request);
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return res;
  } catch {
    const cached =
      (await caches.match(request)) || (await caches.match(request, { ignoreVary: true }));
    if (cached) return cached;
    if (fallback) {
      const fallbackResponse =
        (await caches.match(fallback)) || (await caches.match(fallback, { ignoreVary: true }));
      if (fallbackResponse) return fallbackResponse;
    }
    return unavailable(request);
  }
};

const navigationFallback = (pathname) => {
  if (pathname === "/" || pathname === "/index.html" || pathname === "/recall.html") return "/recall.html";
  if (pathname === "/sources" || pathname === "/sources/" || pathname === "/sources/index.html") {
    return "/sources/index.html";
  }
  if (pathname === "/about.html") return "/about.html";
  if (pathname === "/passport.html") return "/passport.html";
  return "/status/offline.html";
};

const cacheFirst = async (request) => {
  const cached =
    (await caches.match(request)) || (await caches.match(request, { ignoreVary: true }));
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return res;
  } catch {
    return unavailable(request);
  }
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate("/recall.html#profile");
          return client.focus();
        }
      }
      return self.clients.openWindow("/recall.html#profile");
    })
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/admin")) return;

  if (url.pathname === "/api/meta" || url.pathname === "/api/recalls" || url.pathname === "/api/community/trending") {
    event.respondWith(networkFirst(event.request));
    return;
  }
  if (url.pathname.startsWith("/api/")) return;

  if (event.request.mode === "navigate") {
    event.respondWith(networkFirst(event.request, navigationFallback(url.pathname)));
    return;
  }
  event.respondWith(cacheFirst(event.request));
});
