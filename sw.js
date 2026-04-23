// Service worker — cache app shell + all CSVs for full offline use.
// Bump CACHE_VERSION whenever the app shell or data format changes.
const CACHE_VERSION = "v1";
const CACHE_NAME = `40k-codex-${CACHE_VERSION}`;

const APP_SHELL = [
  "./",
  "./index.html",
  "./app.js",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
];

const DATA_FILES = [
  "Factions", "Source", "Last_update",
  "Datasheets", "Datasheets_models", "Datasheets_wargear",
  "Datasheets_abilities", "Datasheets_keywords", "Datasheets_unit_composition",
  "Datasheets_models_cost", "Datasheets_options", "Datasheets_leader",
  "Datasheets_stratagems", "Datasheets_detachment_abilities",
  "Abilities", "Stratagems", "Enhancements", "Detachment_abilities",
].map(n => `./data/${n}.csv`);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache shell first (critical), then data (best-effort).
    await cache.addAll(APP_SHELL);
    await Promise.allSettled(DATA_FILES.map(u => cache.add(u)));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
    self.clients.claim();
  })());
});

// Strategy:
//  - CSV data: stale-while-revalidate (use cached immediately, refresh in background).
//  - App shell: cache-first (fast), fall back to network then cache.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.endsWith(".csv")) {
    event.respondWith(staleWhileRevalidate(req));
  } else {
    event.respondWith(cacheFirst(req));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    // Fall back to index.html for SPA navigations
    if (req.mode === "navigate") {
      const fallback = await cache.match("./index.html");
      if (fallback) return fallback;
    }
    throw e;
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(req);
  const fetchPromise = fetch(req).then(res => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await fetchPromise) || new Response("Offline and not cached", { status: 503 });
}
