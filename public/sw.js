/**
 * AROGYA — Service Worker minimal (P5 PWA).
 * Stratégie volontairement simple : network-first pour les pages de
 * navigation avec repli sur /offline si le réseau échoue. Pas de cache
 * agressif des API/données (éviterait de servir des soldes wallet/sessions
 * périmés) — seule la page /offline est précachée.
 */
const CACHE_NAME = "arogya-shell-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.add(OFFLINE_URL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;

  event.respondWith(
    fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(OFFLINE_URL)) ?? Response.error();
    })
  );
});
