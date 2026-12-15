/* SetHub service worker
 *
 * - Pages are always fetched from the network (they hold private member data,
 *   so they are never cached). If the network is down, show /offline.html.
 * - Static build assets and icons are cached for fast repeat loads.
 * - Shows notifications (from the open app, or from Web Push when enabled)
 *   and deep-links into the right page when one is tapped.
 */
const VERSION = "sethub-v5";
const STATIC_CACHE = `${VERSION}-static`;
const PRECACHE = ["/offline.html", "/launch.html", "/icons/icon-192.png", "/icons/badge-96.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    // Tapping the home-screen icon: paint the cached launch screen (logo and
    // spinner) at once instead of a white page while the app loads.
    if (url.pathname === "/app" && url.searchParams.get("source") === "pwa") {
      event.respondWith(
        caches.match("/launch.html").then((hit) => hit || fetch("/launch.html")).catch(() => fetch(req)),
      );
      return;
    }
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/fonts/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

function show(data) {
  const title = data.title || "SetHub";
  return self.registration.showNotification(title, {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: { href: data.href || "/app" },
  });
}

// Web Push (server-sent). Payload: { title, body, href, tag, badge }
// `badge` is the member's unread total; it goes on the home-screen icon even
// while SetHub is closed.
function setBadge(n) {
  try {
    if (typeof n !== "number") return Promise.resolve();
    if (n > 0 && self.navigator.setAppBadge) return self.navigator.setAppBadge(n).catch(() => undefined);
    if (n <= 0 && self.navigator.clearAppBadge) return self.navigator.clearAppBadge().catch(() => undefined);
  } catch {
    /* unsupported */
  }
  return Promise.resolve();
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  // Tell any open SetHub window too, so it can show an in-app pop-up and
  // refresh its bell (phones often don't show banners for the app in front).
  const tellWindows = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((wins) => wins.forEach((w) => w.postMessage({ type: "push", title: data.title, body: data.body, href: data.href })));
  event.waitUntil(Promise.all([show(data), setBadge(data.badge), tellWindows]));
});

// From the open app: navigator.serviceWorker.controller.postMessage({ type: "notify", ... })
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "notify") event.waitUntil(show(event.data));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || "/app";
  const target = new URL(href, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (w.url.startsWith(self.location.origin) && "focus" in w) {
          w.navigate(target);
          return w.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
