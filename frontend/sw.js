const CACHE = "recallradar-v41";
const ASSETS = [
  "/recall.html",
  "/about.html",
  "/sources/index.html",
  "/passport.html",
  "/manifest.json",
  "/css/tokens.css",
  "/css/base.css",
  "/css/components.css",
  "/css/app.css",
  "/js/motion.js",
  "/js/tour.js",
  "/js/app.js",
  "/js/app-community.js",
  "/js/app-assistant.js",
  "/js/app-warning.js",
  "/js/app-demo.js",
  "/js/i18n.js",
  "/js/i18n-ms.js",
  "/js/i18n-zh.js",
  "/js/i18n-fil.js",
  "/js/about-page.js",
  "/js/sources-page.js",
  "/js/passport-page.js",
  "/js/status-page.js",
  "/js/redirect.js",
  "/suggest-model.mjs",
  "/assets/logo.png",
  "/assets/icons.svg",
  "/assets/hero.svg",
  "/assets/categories.svg",
  "/assets/sketches.svg",
  "/status/offline.html",
  "/status/not-found.html",
  "/status/server-error.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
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
    return Response.error();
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
  const res = await fetch(request);
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return res;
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
