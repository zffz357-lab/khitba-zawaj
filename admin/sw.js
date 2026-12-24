const CACHE = "khitba-admin-pwa-v24";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icons/app.svg", "./contact-requests.js?v=20261216-5", "./requests.js?v=20261216-1", "./settings.js?v=20261216-2", "./announcements.js?v=20261216-2", "./support.js?v=20261216-1", "./social.js?v=20261224-2"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("khitba-admin-pwa-") && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() =>
      caches.match(request, {ignoreSearch: true}).then(cached =>
        cached || (request.mode === "navigate" ? caches.match("./index.html") : undefined)
      )
    )
  );
});
