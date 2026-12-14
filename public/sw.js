const CACHE = "gamcc-municipio-digital-v5";
const CORE = ["/", "/manifest.webmanifest", "/marca-cuatro-canadas.png", "/escudo-gamcc.png", "/isotipo-cuatro-canadas.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("gamcc-municipio-digital-") && key !== CACHE).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || event.request.headers.has("Authorization")) return;
  const navigation = event.request.mode === "navigate";
  const staticAsset = CORE.includes(url.pathname) || url.pathname.startsWith("/_next/static/");
  if (!navigation && !staticAsset) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && response.type !== "opaque") {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => undefined));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (navigation) return (await caches.match("/")) || Response.error();
        return Response.error();
      }),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "Tienes una novedad en la agenda institucional." };
  }
  event.waitUntil(self.registration.showNotification(payload.title || "Municipio Digital", {
    body: payload.body || "Tienes una nueva notificación.",
    icon: "/escudo-gamcc.png",
    badge: "/escudo-gamcc.png",
    tag: payload.tag || "municipio-digital",
    renotify: true,
    data: { url: payload.url || "/?access=1" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || "/?access=1", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        existing.navigate(targetUrl);
        return existing.focus();
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
