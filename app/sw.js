/* Service worker: lets the installed app open with no signal (for example at the back of a service station).
   Network first, so staff always get the latest version when online; the cached copy is the fallback.
   BUILD is replaced with the commit id when the deploy workflow publishes the site, which retires old caches. */
const BUILD = "__BUILD__";
const CACHE = "pearl-eos-" + BUILD;
// Every file the app needs to start. tests/app-shell.test.js fails if a script in index.html is missing here.
const SHELL = [
  "./", "index.html", "manifest.webmanifest", "css/app.css",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png",
  "js/core/primitives.js", "js/core/eos-rules.js", "js/core/bank-csv.js", "js/core/bank-match.js",
  "js/core/review.js", "js/core/settings.js", "js/core/accuracy.js",
  "js/config.js", "js/ui/util.js", "js/adapters/store.js", "js/usecases/usecases.js",
  "js/ui/shell.js", "js/ui/capture.js", "js/ui/eos.js", "js/ui/owner.js", "js/ui/bank.js",
  "js/ui/analytics.js", "js/ui/admin.js", "js/ui/demo.js", "js/adapters/pwa.js", "js/ui/app.js"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache:"reload" })).catch(() => null)))));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("pearl-eos-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !fonts) return;
  if (url.pathname.endsWith("/version.json")) return; // always live: it says which build is running
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.ok && (res.type === "basic" || res.type === "cors")) cache.put(req, res.clone());
      return res;
    } catch {
      const hit = await cache.match(req, { ignoreSearch:true });
      if (hit) return hit;
      if (req.mode === "navigate") return (await cache.match("index.html")) || Response.error();
      return Response.error();
    }
  })());
});
