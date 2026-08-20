// Bump CACHE when the CORE list changes (added/removed/renamed files).
// Edited file contents flow in automatically via revalidation: each load serves
// cache first and refreshes it in the background, so changes land next load.
const CACHE = "split-tool-v5";
const CORE = [
  "./",
  "./index.html",
  "./styles.css?v=6",
  "./js/app.js?v=4",
  "./js/store.js",
  "./js/parser.js",
  "./js/money.js",
  "./js/split.js",
  "./js/output.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Stale-while-revalidate for same-origin GETs; offline navigations fall back
// to the cached shell.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;

  event.respondWith((async () => {
    const isNav = request.mode === "navigate";
    const cached = await caches.match(request, { ignoreSearch: isNav });
    const refresh = fetch(request, { cache: "no-cache" }).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(request, copy));
      }
      return res;
    });

    if (cached) {
      refresh.catch(() => {}); // background update; offline is fine
      return cached;
    }
    try {
      return await refresh;
    } catch {
      if (isNav) {
        const shell = await caches.match("./index.html");
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
