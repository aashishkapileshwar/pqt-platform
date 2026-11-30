/* The website is not an installed app any more (v0.7): the staff phone app is in ../mobile/.
   Browsers that installed the website in v0.6 fetch this file, which removes the old service worker and its cache. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("pearl-eos-")) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type:"window" })) c.navigate(c.url);
})()));
