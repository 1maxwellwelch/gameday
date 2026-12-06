/* Fantasy CBB service worker (Max, 2026-12-05: "as fast as possible").
   The app page opens straight from this device's copy and refreshes it in the background; if a new version
   came down, the page is told so it can reload. Versioned scripts, the libraries and images come from the
   copy here. Live data (Firestore, sign-in, ESPN) is never touched. */
const V = "fcbb-v2", PAGE = "fcbb-page", LIB = "fcbb-lib";
self.addEventListener("install", e => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (![PAGE, LIB].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
const LIB_HOSTS = /^(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|www\.gstatic\.com|fonts\.gstatic\.com|fonts\.googleapis\.com|1maxwellwelch\.github\.io|a\.espncdn\.com)$/;
async function fromLib(req) {
  const c = await caches.open(LIB), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone()).catch(() => {});
  return r;
}
async function page(e) {
  const req = e.request, c = await caches.open(PAGE), key = new URL(req.url); key.search = ""; key.hash = "";
  const hit = await c.match(key.href);
  const net = fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(async r => {
    if (r && r.ok) {
      const body = await r.clone().text(), old = hit ? await hit.clone().text() : null;
      await c.put(key.href, new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } }));
      if (hit && old !== body) { const cl = await self.clients.matchAll({ type: "window" }); cl.forEach(w => w.postMessage({ type: "fcbb-fresh" })); }
    }
    return r;
  });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net;
}
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (/[?&]runner=/.test(u.search)) return;
  if (req.mode === "navigate" && u.origin === location.origin && (u.pathname === "/" || u.pathname === "/index.html")) { e.respondWith(page(e)); return; }
  if (u.origin === location.origin && /\.(js|png|svg|webp|jpg|json)$/.test(u.pathname) && u.search && !/sw\.js$/.test(u.pathname)) { e.respondWith(fromLib(req)); return; }
  if (u.origin === location.origin && /\.(png|svg|webp|jpg)$/.test(u.pathname)) { e.respondWith(fromLib(req)); return; }
  if (LIB_HOSTS.test(u.hostname) && !/blobs\.json$/.test(u.pathname)) { e.respondWith(fromLib(req)); return; }
});
