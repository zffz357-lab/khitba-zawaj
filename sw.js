const CACHE = "zawaj-public-pwa-v98";
const FILES = [
  "./",
  "./index.html",
  "./css/style.css?v=20261227-media-publish-2",
  "./js/app.js?v=20261216-10",
  "./js/card-preview.js?v=20261216-1",
  "./js/home-banners.js?v=20261209-3",
  "./js/support-center.js?v=20261215-2",
  "./js/account-center.js?v=20261224-2",
  "./js/private-chat.js?v=20261224-2",
  "./js/site-clock.js?v=20261216-1",
  "./js/update-announcements.js?v=20261216-1",
  "./js/social-community.js?v=20261228-community-fast-2",
  "./manifest.webmanifest",
  "./icons/app.svg"
];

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
        keys.filter(key => (key.startsWith("zawaj-public-pwa-") || key.startsWith("zawaj-maintenance-pwa-")) && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Signed private marriage photos must never be persisted in the offline cache.
  if (url.pathname.includes('/storage/v1/object/sign/marriage-request-photos/')) return;

  const isStaticAsset = /\\.(?:css|js|mjs|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|webmanifest)$/i.test(url.pathname);
  if (isStaticAsset) {
    const cachedPromise = caches.match(request);
    const networkPromise = fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    });
    event.respondWith(cachedPromise.then(cached => cached || networkPromise).catch(() =>
      caches.match(request, {ignoreSearch: true})
    ));
    event.waitUntil(networkPromise.catch(() => {}));
    return;
  }

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok && request.mode === "navigate") {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() =>
      caches.match(request).then(cached =>
        cached || (request.mode === "navigate" ? caches.match("./index.html") : undefined)
      )
    )
  );
});
