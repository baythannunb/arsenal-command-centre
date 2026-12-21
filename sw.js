/* Mentality Men's Club. Keeps the app working offline.
   The app only changes when you tap "Update now" in the banner. This file never changes between versions on purpose. */
const CACHE = "mmc-shell";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
const fresh = u => new Request(u, { cache: "reload" });
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(fresh))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;            // database and font requests go straight out
  if (u.pathname.endsWith("/version.json")) return;                           // the update check always asks the server
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(m => m || fetch(u.href, { cache: "reload" }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match("index.html"))));
});
