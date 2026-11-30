/* Adapter: the installable staff phone app (PWA, mobile/) and the website's link to it.
   In the phone app: install prompt, offline start (service worker), update prompt.
   Works in Chrome and Edge (Android) and Safari (iPhone: Share → Add to Home Screen).
   On the website: no install and no service worker; staff get a link to the phone app instead.
   Both show the offline banner and the running build. The service worker is skipped inside Claude (sandbox). */
const Pwa = { installEvt:null, standalone:false, ios:false, online:true, build:null, waiting:null };

function initPwa() {
  Pwa.standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  Pwa.ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  Pwa.online = navigator.onLine !== false;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); Pwa.installEvt = e; pwaRefresh(); });
  addEventListener("appinstalled", () => { Pwa.installEvt = null; Pwa.standalone = true; toast("Installed. Open Pearl EOS from your home screen."); pwaRefresh(); });
  addEventListener("online", () => { Pwa.online = true; pwaRefresh(); toast("Back online"); });
  addEventListener("offline", () => { Pwa.online = false; pwaRefresh(); });
  fetch(ASSET_BASE + "version.json", { cache:"no-store" }).then(r => r.ok ? r.json() : null).then(v => { if (v) { Pwa.build = v; pwaRefresh(); } }).catch(() => {});
  // App shortcuts open a page directly (./?go=capture)
  const goTo = new URLSearchParams(location.search).get("go");
  if (goTo && state.user && ROUTES[goTo] && can(ROUTES[goTo].perm)) go(goTo);
  // v0.6 installed the website as an app: remove that service worker so the website is a plain website again
  if (SURFACE === "web" && "serviceWorker" in navigator && !window.claude?.use) navigator.serviceWorker.getRegistrations?.().then(rs => rs.forEach(r => { if (!r.scope.includes("/mobile/")) r.unregister(); })).catch(() => {});
  if (SURFACE === "mobile" && pwaCanUseWorker()) navigator.serviceWorker.register("sw.js").then(reg => {
    const check = w => { if (w && navigator.serviceWorker.controller) { Pwa.waiting = w; pwaRefresh(); } };
    check(reg.waiting);
    reg.addEventListener("updatefound", () => { const w = reg.installing; w?.addEventListener("statechange", () => { if (w.state === "installed") check(w); }); });
  }).catch(() => {});
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener?.("controllerchange", () => { if (Pwa.reloading) location.reload(); });
}
function pwaCanUseWorker() {
  if (!("serviceWorker" in navigator) || window.claude?.use) return false;
  return location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname);
}
// Only redraw what depends on these flags, so a half-typed form isn't disturbed
function pwaRefresh() {
  document.querySelectorAll("[data-pwa]").forEach(n => { n.outerHTML = n.dataset.pwa === "card" ? installCard() : n.dataset.pwa === "net" ? netBar() : updateBar(); });
  if (state.user && !$("#view [data-pwa='net']") && !Pwa.online) $("#view")?.insertAdjacentHTML("afterbegin", netBar());
  if (state.user && !$("#view [data-pwa='upd']") && Pwa.waiting) $("#view")?.insertAdjacentHTML("afterbegin", updateBar());
}
const buildLabel = () => !Pwa.build ? `v${APP_VERSION}` : Pwa.build.commit === "local" ? `v${Pwa.build.version} · local copy` : `v${Pwa.build.version} · ${String(Pwa.build.commit || "").slice(0, 7)} · ${ddmmyy(String(Pwa.build.built_at || "").slice(0, 10))}`;

function netBar() {
  if (Pwa.online) return `<span data-pwa="net" hidden></span>`;
  return `<div class="netbar" data-pwa="net" role="status">${ICON.offline}<span>You're offline. ${Store.mode === "local" ? "Entries are saved on this device." : "Changes can't be saved until you reconnect."} AI reading needs a connection.</span></div>`;
}
function updateBar() {
  if (!Pwa.waiting) return `<span data-pwa="upd" hidden></span>`;
  return `<div class="banner info" data-pwa="upd" role="status">${ICON.info}<div class="grow"><b>A new version is ready</b><div class="small">Reload to use it. Anything you've typed is kept as a draft.</div></div><button class="btn sm primary" data-act="pwaUpdate">Reload</button></div>`;
}
// On the website: where staff get the phone app
function appLinkCard(opts = {}) {
  const url = new URL(LINKS.mobile, location.href).href;
  return `<div class="card" data-pwa="card"><h3>${ICON.install} Staff phone app</h3>
    <p class="small muted" style="margin:0">Site staff capture receipts and submit the EOS report from the phone app. It installs on Android and iPhone, opens full screen and works without a signal. Open this link on the phone:</p>
    <div class="applink"><span class="mono">${esc(url)}</span></div>
    <div class="btnrow"><a class="btn primary" href="${LINKS.mobile}">Open the phone app</a><button class="btn" data-act="pwaCopy" data-url="${esc(url)}">Copy link</button>${opts.dismiss ? `<button class="btn ghost" data-act="pwaDismiss">Not now</button>` : ""}</div></div>`;
}
function installCard(opts = {}) {
  if (SURFACE === "web") return appLinkCard(opts);
  let body;
  if (Pwa.standalone) body = `<p class="small" style="margin:0">${ICON.check} Installed on this device. It opens full screen from the home screen and works without a signal.</p>`;
  else if (Pwa.installEvt) body = `<p class="small muted" style="margin:0">Add Pearl EOS to this device's home screen. It opens full screen and works without a signal.</p><div class="btnrow"><button class="btn primary" data-act="pwaInstall">${ICON.install} Install app</button>${opts.dismiss ? `<button class="btn ghost" data-act="pwaDismiss">Not now</button>` : ""}</div>`;
  else if (Pwa.ios) body = `<ol class="small" style="margin:0;padding-left:18px"><li>Open this page in <b>Safari</b>.</li><li>Tap <b>Share</b> (the square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>${opts.dismiss ? `<div class="btnrow"><button class="btn ghost sm" data-act="pwaDismiss">Not now</button></div>` : ""}`;
  else if (!pwaCanUseWorker()) body = `<p class="small muted" style="margin:0">Install works on the published site (https). Inside Claude, open the app's own link instead.</p>`;
  else body = `<p class="small muted" style="margin:0">Use your browser's menu: <b>Install app</b> or <b>Add to Home Screen</b> (Chrome, Edge, Samsung Internet or Safari).</p>`;
  return `<div class="card" data-pwa="card"><h3>${ICON.install} Pearl EOS on your phone</h3>${body}<p class="small muted" style="margin:0">Owners and administrators: <a href="${LINKS.web}">open the website</a>.</p></div>`;
}
const installNudge = () => {
  let dismissed = false; try { dismissed = localStorage.getItem("pe.installDismissed") === "1"; } catch {}
  if (dismissed) return "";
  if (SURFACE === "web") return state.role === "staff" ? appLinkCard({ dismiss:true }) : "";
  return Pwa.standalone || !(Pwa.installEvt || Pwa.ios) ? "" : installCard({ dismiss:true });
};
ACT.pwaInstall = async () => { const e = Pwa.installEvt; if (!e) return; e.prompt(); try { await e.userChoice; } catch {} Pwa.installEvt = null; pwaRefresh(); };
ACT.pwaDismiss = () => { try { localStorage.setItem("pe.installDismissed", "1"); } catch {} document.querySelectorAll("[data-pwa='card']").forEach(n => n.remove()); };
ACT.pwaUpdate = () => { if (state.eosDirty) saveDraftLocal(); Pwa.reloading = true; Pwa.waiting?.postMessage("SKIP_WAITING"); setTimeout(() => location.reload(), 1500); };
ACT.pwaCopy = async t => { try { await navigator.clipboard.writeText(t.dataset.url); toast("Link copied"); } catch { toast("Copy the link above"); } };
