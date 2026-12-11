const CACHE_NAME = "recallradar-asean-v106";
const SHELL_CACHE = CACHE_NAME;

const CORE_ASSETS = [
  "/",
  "/index.html",
  "/recall.html",
  "/monitor/",
  "/impact.html",
  "/about.html",
  "/category.html",
  "/outcome-reporting.js?v=web-2",
  "/outcome-reporting.css?v=web-1",
  "/heat/",
  "/heat/heat.css",
  "/heat/heat.js",
  "/heat/heat-model.mjs",
  "/heat/official-alerts.json",
  "/escalation.js",
  "/escalation-model.mjs",
  "/translation-status.mjs",
  "/sources",
  "/sources/",
  "/sources/sources.css",
  "/sources/sources.js",
  "/passport.html",
  "/passport.css",
  "/passport.js",
  "/suite.css",
  "/ui.css",
  "/motion.css?v=web-1",
  "/monitor/monitor.js",
  "/site-i18n.js",
  "/i18n/common.js",
  "/i18n/home.js",
  "/i18n/monitor.js",
  "/i18n/heat.js",
  "/i18n/sources.js",
  "/i18n/passport.js",
  "/i18n/impact.js",
  "/i18n/about.js",
  "/i18n/category.js",
  "/i18n/changelog.js",
  "/i18n/admin.js",
  "/i18n/admin-dynamic.js",
  "/i18n/status.js",
  "/monitor/prices.json",
  "/monitor/cambodia.json",
  "/monitor/indonesia.json",
  "/monitor/lao-pdr.json",
  "/monitor/myanmar.json",
  "/monitor/philippines.json",
  "/monitor/timor-leste.json",
  "/styles.css?v=web-27",
  "/app.js?v=web-36",
  "/recall-i18n.js?v=web-35",
  "/recall-suite.css?v=web-42",
  "/a2ui.js?v=web-27",
  "/status/status.css?v=web-27",
  "/status/not-found.html",
  "/status/server-error.html",
  "/status/offline.html",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
  "/icons/logo.png",
  "/theme.js",
  "/api/community-flags",
  "/api/recalls",
  "/api/meta",
  "/images/people/supermarket-checkout.jpg",
  "/images/people/pharmacy.jpg",
  "/images/people/market-vendor.jpg",
  "/images/people/family-kitchen.jpg",
  "/images/people/laboratory.jpg",
  "/images/people/cosmetics.jpg",
  "/images/people/medical-device.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        CORE_ASSETS.map(async (asset) => {
          try {
            const response = await fetch(new Request(asset, { cache: "reload" }));
            if (response.ok) {
              await cache.put(asset, response.clone());
            }
          } catch {
            // The app shell should still install if an API or icon is briefly unavailable.
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith("recallradar-asean-") && key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function isAdminApi(url) {
  return url.pathname.startsWith("/api/admin/");
}

function isCacheableApi(url) {
  if (url.pathname === "/api/community-flags") return true;
  if (url.pathname === "/api/meta") return true;
  if (url.pathname === "/api/sources") return true;
  if (url.pathname.startsWith("/api/passports/")) return true;
  if (url.pathname === "/api/recalls") {
    return !url.search || url.search === "?";
  }
  return false;
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(cacheKey || request, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const url = new URL(request.url);
    // Module scripts send an Origin header that the precache request omits.
    const isShellAsset = !cacheKey && CORE_ASSETS.includes(url.pathname + url.search);
    const cached = await cache.match(cacheKey || request, { ignoreVary: isShellAsset });
    if (cached) {
      if (!cacheKey) return cached;
      const headers = new Headers(cached.headers);
      headers.set("X-RecallRadar-Cache", "1");
      return new Response(cached.body, { status: cached.status, headers });
    }
    throw error;
  }
}

async function statusPage(cache, path, status, fallback) {
  const page = await cache.match(path);
  if (!page) return fallback;
  return new Response(page.body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function navigate(request, url) {
  const cache = await caches.open(SHELL_CACHE);
  const pageKey = url.pathname === "/" ? "/index.html" : url.pathname;
  const home =
    ["/index.html", "/recall.html", "/monitor/", "/impact.html", "/heat/", "/sources", "/sources/"].includes(pageKey) ||
    pageKey.startsWith("/p/");
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok && home) {
      await cache.put(pageKey, response.clone()).catch(() => {});
    }
    if (response.status === 404) return statusPage(cache, "/status/not-found.html", 404, response);
    if (response.status >= 500) return statusPage(cache, "/status/server-error.html", response.status, response);
    return response;
  } catch {
    const shell = home && await cache.match(pageKey);
    if (shell) return shell;
    return statusPage(cache, "/status/offline.html", 503, new Response(
      "RecallRadar is offline. Reconnect to try again.",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
    ));
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isAdminApi(url)) return;

  if (url.pathname.startsWith("/api/")) {
    if (!isCacheableApi(url)) return;
    const cacheKey = url.pathname === "/api/recalls" ? "/api/recalls" : url.pathname;
    event.respondWith(networkFirst(request, cacheKey));
    return;
  }

  event.respondWith(request.mode === "navigate" ? navigate(request, url) : networkFirst(request));
});
