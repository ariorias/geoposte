/* GeoPoste Campo — Service Worker para operación offline en campo */
const APP_CACHE = "geoposte-campo-app-v12";
const TILE_CACHE = "geoposte-campo-tiles-v1";
const MAX_TILES = 300;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.json",
  "./icon.svg",
  "./js/config.js",
  "./js/storage.js",
  "./js/geodesy.js",
  "./js/map_init.js",
  "./js/crosshair.js",
  "./js/quick_strip.js",
  "./js/gps.js",
  "./js/bulk.js",
  "./js/editor.js",
  "./js/render.js",
  "./js/follow_nav.js",
  "./js/kml_io.js",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((url) =>
            cache.add(new Request(url, { mode: url.startsWith("http") ? "cors" : "same-origin" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_CACHE && k !== TILE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimTileCache() {
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) {
    const excess = keys.length - MAX_TILES;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  const isTile =
    url.hostname.includes("arcgisonline.com") ||
    url.hostname.includes("openstreetmap.org");

  if (isTile) {
    event.respondWith(
      caches.open(TILE_CACHE).then((cache) =>
        fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              cache.put(req, resp.clone()).then(trimTileCache).catch(() => {});
            }
            return resp;
          })
          .catch(() => cache.match(req))
      )
    );
    return;
  }

  // Archivos de la app (mismo origen): network-first para recibir mejoras al instante en GitHub Pages, con fallback offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(APP_CACHE).then((cache) =>
        fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              cache.put(req, resp.clone()).catch(() => {});
            }
            return resp;
          })
          .catch(() =>
            cache.match(req).then((cached) => cached || (req.mode === "navigate" ? cache.match("./index.html") : undefined))
          )
      )
    );
    return;
  }

  // Leaflet CDN y recursos externos: cache-first para máximo rendimiento en campo
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok && url.hostname === "unpkg.com") {
          const copy = resp.clone();
          caches.open(APP_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return resp;
      });
    })
  );
});
