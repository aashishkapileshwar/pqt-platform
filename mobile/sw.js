/* Service worker for the staff phone app (scope: mobile/). Lets the installed app open with no signal (for example at the back of a service station).
   Network first, so staff always get the latest version when online; the cached copy is the fallback.
   BUILD is replaced with the commit id when the deploy workflow publishes the site, which retires old caches. */
const BUILD = "__BUILD__";
const CACHE = "pearl-eos-" + BUILD;
// Every file the app needs to start. tests/run-node.js fails if a script in mobile/index.html is missing here.
const SHELL = [
  "./", "index.html", "manifest.webmanifest", "../app/css/app.css", "../app/icons/icon-192.png",
  "../app/icons/icon-512.png", "../app/icons/maskable-512.png", "../app/icons/apple-touch-icon.png",
  "../app/samples/extractions.json", "../app/js/core/primitives.js", "../app/js/core/eos-rules.js",
  "../app/js/core/bank-csv.js", "../app/js/core/bank-match.js", "../app/js/core/review.js",
  "../app/js/core/settings.js", "../app/js/core/accuracy.js", "../app/js/core/audit.js", "../app/js/config.js", "../app/js/ui/util.js",
  "../app/js/adapters/store.js", "../app/js/usecases/usecases.js", "../app/js/ui/shell.js",
  "../app/js/ui/capture.js", "../app/js/ui/eos.js", "../app/js/ui/owner.js", "../app/js/ui/bank.js",
  "../app/js/ui/analytics.js", "../app/js/ui/admin.js", "../app/js/ui/demo.js", "../app/js/adapters/pwa.js",
  "../app/js/ui/app.js"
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
      // Pages and screens always check with the server first, so an update is never hidden by the browser's cache
      const res = await fetch(req, req.mode === "navigate" || url.origin === location.origin ? { cache:"no-cache" } : undefined);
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
