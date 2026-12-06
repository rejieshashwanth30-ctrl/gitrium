/* ADYK Gitrium Minimal Safe Service Worker (v1)
 * Security guarantees:
 * - NEVER caches /api/* responses, GitHub tokens, /auth/* callbacks, or private authenticated pages.
 * - ONLY caches same-origin static/public build assets and icons.
 * - Clears any runtime caches immediately on CLEAR_USER_CACHES message.
 */

const STATIC_CACHE = "gitrium-static-v1";
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/logo.png",
  "/gitrium-official-logo.png",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/icon-maskable-512x512.png",
  "/icons/apple-touch-icon.png",
];

const NEVER_CACHE_PREFIXES = [
  "/api/",
  "/auth/",
  "/dashboard",
  "/repositories",
  "/contributions",
  "/skills",
  "/evidence",
  "/integrity",
  "/analysis",
  "/career",
  "/reports",
  "/profile",
  "/settings",
  "/github-connect",
  "/select-repositories",
  "/login",
  "/signup",
  "/resend-confirmation",
];

function isCacheableStaticRequest(request) {
  if (request.method !== "GET") return false;
  if (request.headers.get("authorization")) return false;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;

  for (const prefix of NEVER_CACHE_PREFIXES) {
    if (url.pathname === prefix || url.pathname.startsWith(prefix + "/") || url.pathname.startsWith(prefix)) {
      return false;
    }
  }

  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    STATIC_ASSETS.includes(url.pathname)
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== STATIC_CACHE) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_USER_CACHES") {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
    );
  }
});

self.addEventListener("fetch", (event) => {
  if (!isCacheableStaticRequest(event.request)) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }
        const clone = response.clone();
        caches
          .open(STATIC_CACHE)
          .then((cache) => cache.put(event.request, clone))
          .catch(() => {});
        return response;
      });
    })
  );
});
