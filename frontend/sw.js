const CACHE_NAME = "recallradar-asean-v4";
const SHELL_CACHE = CACHE_NAME;

const CORE_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/a2ui.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
  "/api/recalls",
  "/api/meta",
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
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function isAdminApi(url) {
  return url.pathname.startsWith("/api/admin/");
}

function isCacheableApi(url) {
  if (url.pathname === "/api/meta") return true;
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
    const cached = await cache.match(cacheKey || request);
    if (cached) return cached;
    throw error;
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

  event.respondWith(
    (async () => {
      try {
        return await networkFirst(request);
      } catch (error) {
        if (request.mode === "navigate") {
          const cache = await caches.open(SHELL_CACHE);
          const cachedPage = await cache.match("/index.html");
          if (cachedPage) return cachedPage;
        }
        throw error;
      }
    })()
  );
});
