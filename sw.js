const CACHE = "zawaj-maintenance-pwa-v78";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icons/app.svg"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith("zawaj-public-pwa-") || key.startsWith("zawaj-maintenance-pwa-"))
      .filter(key => key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
    return response;
  }).catch(() => caches.match(request, {ignoreSearch:true}).then(cached =>
    cached || (request.mode === "navigate" ? caches.match("./index.html") : undefined)
  )));
});
