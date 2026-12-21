/* Mentality Men's Club. Shows notifications. Kept separate from sw.js so app updates still only happen when you tap "Update now". */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || "Mentality Men's Club", { body: d.body || "", tag: d.tag || "mmc", renotify: true, icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const home = new URL("./", self.location.href).href, url = new URL((e.notification.data && e.notification.data.url) || "./", home).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    for (const c of cs) if (c.url.startsWith(home) && "focus" in c) { c.focus(); return c.navigate ? c.navigate(url).catch(() => {}) : undefined; }
    return self.clients.openWindow(url);
  }));
});
