/* ───────────── Session (demo sign-in) ───────────── */
const can = p => !!state.role && (PERMS[state.role] || []).includes(p);
function userSites() { return state.user ? state.user.sites.filter(c => SITES[c]) : []; }
function setSession(u) {
  state.user = u; state.role = u.role; state.route = HOME[u.role];
  state.detailId = null; state.ownerId = null; state.eos = null; state.eosDirty = false; state.eosStage = "form";
  if (u.sites.length && !u.sites.includes(state.site)) { state.site = u.sites[0]; state.date = todayIn(SITES[state.site].tz); }
  state.bankSite = u.sites[0] || state.bankSite;
  try { localStorage.setItem("pe.session", u.id); } catch {}
  render();
}
function restoreSession() {
  try { const id = localStorage.getItem("pe.session"); const u = USERS.find(x => x.id === id && x.active !== false); if (u) { state.user = u; state.role = u.role; state.route = HOME[u.role]; if (u.sites.length && !u.sites.includes(state.site)) state.site = u.sites[0]; state.bankSite = u.sites[0] || state.bankSite; } } catch {}
}

/* ───────────── Theme ───────────── */
function getTheme() { try { return localStorage.getItem("pe.theme") || "system"; } catch { return "system"; } }
function applyTheme(t) {
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("pe.theme", t); } catch {}
}
applyTheme(getTheme());
const themeSeg = () => { const t = getTheme(); return `<div class="themeseg" role="group" aria-label="Theme">${[["light","Light",ICON.sun],["dark","Dark",ICON.moon],["system","System",ICON.monitor]].map(([v,l,i]) => `<button data-act="theme" data-v="${v}" aria-pressed="${t === v}">${i}${l}</button>`).join("")}</div>`; };

/* ───────────── Sign-in page ───────────── */
const RINGS = '<svg class="rings" viewBox="0 0 520 520" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><circle cx="260" cy="260" r="250"/><circle cx="260" cy="260" r="180"/><circle cx="260" cy="260" r="110"/></svg>';
function renderSignIn(err) {
  document.body.dataset.role = "";
  document.title = SURFACE === "mobile" ? "Sign in · Pearl EOS" : "Sign in · Pearl Energy";
  const mobile = SURFACE === "mobile", accounts = USERS.filter(u => u.active !== false && SURFACE_ROLES[SURFACE].includes(u.role)).slice(0, 6);
  const prevEmail = $("#siEmail")?.value || "";
  $("#app").innerHTML = `<div class="signin">
    <section class="brandpanel">${RINGS}
      <div class="logo"><span class="mk">${LOGO}</span>Pearl Energy</div>
      ${mobile ? `<h1>End of shift, from your phone.</h1>
      <p>Photograph the shift receipts, type the EOS report and fix any differences before you submit.</p>` : `<h1>Your sites' end of shift, checked every day.</h1>
      <p>Staff capture the shift receipts and submit the EOS report from their phone. Business owners review discrepancies, match bank settlements and see how each site is trading.</p>`}
      <div class="steps-demo"><b>Demo in four steps</b><ol>
        <li>Sign in as <b>Truganina staff</b>, capture the sample receipts and submit the EOS report for Thu 26/11/26.</li>
        <li>Sign out and sign in as the <b>business owner</b>.</li>
        <li>Review the flagged report, then go to <b>Bank</b> and load the sample statement.</li>
        <li>Open <b>Analytics</b>. Load the synthetic November history if the charts are empty.</li></ol></div>
      <div class="foot">Pearl Energy · Authorised users only · Proof of concept by PQT</div>
    </section>
    <section class="formpanel"><form class="signform" id="signForm" novalidate>
      <div class="stack" style="gap:4px"><h2>Sign in</h2><p class="small muted" style="margin:0">${mobile ? "Site staff app. Use your work email." : "Use your work email."}</p></div>
      ${err ? `<div class="banner bad" role="alert">${ICON.warn}<div><b>${esc(err.title)}</b><div class="small">${esc(err.body)}</div></div></div>` : ""}
      <label class="lbl">Email<input class="field" id="siEmail" type="email" autocomplete="username" inputmode="email" placeholder="name@company.com" value="${esc(err?.email ?? prevEmail)}" ${err?.field === "email" ? 'aria-invalid="true" aria-describedby="siEmailErr"' : ""}>${err?.field === "email" ? `<span class="err" id="siEmailErr">${esc(err.msg)}</span>` : ""}</label>
      <label class="lbl">Password<span class="pw"><input class="field" id="siPw" type="password" autocomplete="current-password" placeholder="Demo: any password" ${err?.field === "pw" ? 'aria-invalid="true" aria-describedby="siPwErr"' : ""}><button type="button" class="iconbtn" data-act="pwToggle" aria-label="Show password" aria-pressed="false">${ICON.eye}</button></span>${err?.field === "pw" ? `<span class="err" id="siPwErr">${esc(err.msg)}</span>` : ""}</label>
      <button class="btn primary block" type="submit" id="siGo">Sign in</button>
      <button type="button" class="btn ghost sm" style="align-self:flex-start;padding-left:0" data-act="forgot">Forgot password?</button>
      <div class="demoacc"><span class="eyebrow">Prototype only · demo accounts</span>
        ${accounts.map(u => `<button type="button" data-act="demoAcc" data-id="${u.id}"><span class="ini">${esc(u.initials)}</span><span class="grow stack" style="gap:0"><b class="small">${esc(u.name)}</b><span class="small muted">${esc(ROLE_LABEL[u.role])} · ${esc(u.sites.map(c => SITES[c].name).join(", "))}</span></span></button>`).join("")}
        <span class="small muted">No real accounts exist. Don't type a real password: any password works for these demo emails, and nothing you type is sent anywhere.</span>
      </div>
      <div class="otherside small">${mobile ? `Business owner or administrator? <a href="${LINKS.web}">Open the website</a>` : `Site staff? <a href="${LINKS.mobile}">Get the phone app</a>`}</div>
    </form></section></div>`;
  $("#signForm").addEventListener("submit", ev => { ev.preventDefault(); doSignIn(); });
}
function doSignIn() {
  const email = ($("#siEmail").value || "").trim(), pw = $("#siPw").value || "";
  if (!email) return renderSignIn({ field:"email", msg:"Enter your email address.", email });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return renderSignIn({ field:"email", msg:"Enter an email address like name@company.com.", email });
  if (!pw) { renderSignIn({ field:"pw", msg:"Enter your password.", email }); $("#siPw").focus(); return; }
  const u = USERS.find(x => x.email.toLowerCase() === email.toLowerCase());
  const suspended = u && u.active === false;
  const b = $("#siGo"); b.disabled = true; b.innerHTML = `<span class="spin"></span> Signing in…`;
  setTimeout(() => {
    if (!u) { renderSignIn({ title:"Email or password is incorrect", body:"Check them and try again. In this demo, use one of the demo accounts below.", email }); return; }
    if (!SURFACE_ROLES[SURFACE].includes(u.role)) { renderSignIn({ title:"This app is for site staff", body:`${ROLE_LABEL[u.role]}s use the website. Use the link below.`, email }); return; }
    if (suspended) { renderSignIn({ title:"This account is suspended", body:"Ask your administrator to restore access.", email }); return; }
    setSession(u); toast(`Signed in as ${u.name}`);
  }, 600);
}
ACT.demoAcc = t => { const u = USERS.find(x => x.id === t.dataset.id); if (!u) return; $("#siEmail").value = u.email; $("#siPw").value = "demo-password"; doSignIn(); };
ACT.pwToggle = t => { const i = $("#siPw"), show = i.type === "password"; i.type = show ? "text" : "password"; t.setAttribute("aria-pressed", show); t.setAttribute("aria-label", show ? "Hide password" : "Show password"); };
ACT.forgot = () => openSheet(`<h2>Forgot password?</h2><p class="small" style="margin:0">Your administrator resets passwords. Self-service reset depends on the sign-in method, which is still to be decided (for example Microsoft 365 or Google sign-in).</p><button class="btn" data-act="closeSheet">Close</button>`);

/* ───────────── App shell ───────────── */
function buildShell() {
  $("#app").innerHTML = `<div class="shell">
    <header class="topbar">
      <button class="logo" data-act="home" aria-label="Pearl Energy home"><span class="mk">${LOGO}</span>Pearl Energy</button>
      <span class="mod" id="modName"></span><span class="sp"></span>
      <button class="avatar" data-act="account" aria-haspopup="menu" id="avatarBtn"></button>
    </header>
    <nav class="sidenav" id="sidenav" aria-label="Main"></nav>
    <main id="view" aria-live="polite"></main>
    <nav class="tabbar" id="tabbar" aria-label="Sections"></nav>
  </div>`;
}
function navBadge(r) {
  if (r === "reports") { const n = latestReports().filter(needsReview).length; return n ? `<span class="badge" aria-label="${n} to review">${n}</span>` : ""; }
  if (r === "bank" && typeof bankIssueCount === "function") { const n = bankIssueCount(); return n ? `<span class="badge" aria-label="${n} bank items to check">${n}</span>` : ""; }
  return "";
}
function renderChrome() {
  const u = state.user; if (!u || !$(".shell")) return;
  $("#modName").textContent = { staff:"End of Shift", owner:"Reconciliation", admin:"Administration" }[state.role] || "";
  $("#avatarBtn").innerHTML = `<span class="ini">${esc(u.initials)}</span><span class="who"><b>${esc(u.name)}</b><span>${esc(ROLE_LABEL[u.role])}</span></span>`;
  $("#avatarBtn").setAttribute("aria-label", `Account: ${u.name}`);
  const items = NAV[state.role] || [];
  let grp = null, side = "";
  items.forEach(r => { const R = ROUTES[r]; if (R.group !== grp) { grp = R.group; side += `<div class="grp">${esc(grp)}</div>`; }
    side += `<button class="navbtn" data-act="go" data-v="${r}" aria-current="${state.route === r ? "page" : "false"}">${ICON[R.icon]}<span${R.short ? ' class="full"' : ""}>${esc(R.label)}</span>${R.short ? `<span class="short">${esc(R.short)}</span>` : ""}${navBadge(r)}</button>`; });
  side += `<div class="foot"><button class="navbtn" data-act="go" data-v="settings" aria-current="${state.route === "settings" ? "page" : "false"}">${ICON.gear}<span>Settings</span></button></div>`;
  $("#sidenav").innerHTML = side;
  $("#tabbar").innerHTML = items.map(r => { const R = ROUTES[r];
    return r === "capture" ? `<button class="tab capture" data-act="go" data-v="capture" aria-current="${state.route === r ? "page" : "false"}"><span class="ring">${ICON.cam}</span>Capture</button>`
      : `<button class="tab" data-act="go" data-v="${r}" aria-current="${state.route === r ? "page" : "false"}">${ICON[R.icon]}${esc(R.short || R.label)}${navBadge(r)}</button>`; }).join("");
}
function ctxStrip() {
  const s = site(), many = userSites().length > 1;
  return `<div class="ctxbar">
    ${many ? `<button class="chipbtn" data-act="pickSite" aria-label="Change site"><span class="dot" style="background:var(--accent)"></span>${esc(s.name)} ${esc(s.state)} ${ICON.down}</button>` : `<span class="chipbtn" style="cursor:default"><span class="dot" style="background:var(--accent)"></span>${esc(s.name)} ${esc(s.state)}</span>`}
    <button class="chipbtn" data-act="ctx" aria-label="Change business date"><span class="mono">${esc(shortDay(state.date))} ${esc(ddmmyy(state.date))}</span> ${ICON.down}</button>
    ${Store.mode === "local" ? '<span class="pill warn" title="Records are saved in this browser only">This browser</span>' : ""}</div>`;
}
function site() { return SITES[state.site]; }
function setCtx(siteCode, date) {
  state.site = siteCode; state.date = date; state.eos = null; state.eosDirty = false; state.eosStage = "form";
  try { localStorage.setItem("shiftclose.ctx", JSON.stringify({ site: siteCode, date })); } catch {}
  render();
}
function go(route) {
  if (state.route === "eos" && state.eosDirty) saveDraftLocal();
  state.route = route; state.detailId = null; state.ownerId = null; closeSheet(); closeMenu();
  if (route === "capture" && state.capture.stage === "review") { const r = state.receipts.find(x => x.id === state.capture.recordId); if (r && r.status === "CONFIRMED") resetCapture(); }
  render(); const v = $("#view"); if (v) v.scrollTop = 0;
}
function latestReports() {
  const m = new Map();
  state.reports.filter(r => r.status && r.status !== "DRAFT").forEach(r => { const k = r.site + "|" + r.business_date, p = m.get(k); if (!p || (r.revision || 1) > (p.revision || 1)) m.set(k, r); });
  return [...m.values()].sort((a,b) => (b.business_date || "").localeCompare(a.business_date || "") || (b.submitted_at || "").localeCompare(a.submitted_at || ""));
}
// reviewStatus and needsReview come from core/review.js

function render() {
  if (!state.user) { renderSignIn(); return; }
  if (!SURFACE_ROLES[SURFACE].includes(state.role)) { renderWrongSurface(); return; }
  if (!$(".shell")) buildShell();
  document.body.dataset.role = state.role;
  renderChrome();
  const v = $("#view"), r = state.route, R = ROUTES[r];
  document.title = `${R?.label || "Pearl Energy"} · Pearl Energy`;
  if (!R || !can(R.perm)) { v.innerHTML = viewDenied(r); return; }
  if (state.detailId) { const rec = state.receipts.find(x => x.id === state.detailId); if (rec) { v.innerHTML = viewReceipt(rec, false); if (v.querySelector("dd[data-uid]")) hydrateNames(); return; } state.detailId = null; }
  if (r === "today") v.innerHTML = ctxStrip() + viewToday();
  else if (r === "capture") v.innerHTML = ctxStrip() + viewCapture();
  else if (r === "eos") { v.innerHTML = ctxStrip() + viewEos(); if (state.eosStage === "form") recalcEos(); }
  else if (r === "overview") v.innerHTML = viewOverview();
  else if (r === "reports") v.innerHTML = state.ownerId ? viewOwnerReport() : viewReports();
  else if (r === "bank") v.innerHTML = viewBank();
  else if (r === "analytics") { v.innerHTML = viewAnalytics(); wireCharts(); }
  else if (r === "sites") v.innerHTML = viewAdminSites();
  else if (r === "rules") v.innerHTML = viewAdminRules();
  else if (r === "users") v.innerHTML = viewAdminUsers();
  else if (r === "accuracy") v.innerHTML = viewAccuracy();
  else if (r === "changes") v.innerHTML = viewChangeLog();
  else if (r === "settings") v.innerHTML = viewSettings();
  if (typeof netBar === "function") v.insertAdjacentHTML("afterbegin", netBar() + updateBar());
  if (v.querySelector("dd[data-uid],[data-uid-name]")) hydrateNames();
}
// Signed in on the website, then opened the staff app on the same device (they share the session)
function renderWrongSurface() {
  document.body.dataset.role = "";
  $("#app").innerHTML = `<div class="signin"><section class="formpanel"><div class="signform"><div class="logo" style="color:var(--ink)"><span class="mk">${LOGO}</span>Pearl Energy</div>
    <h2>This app is for site staff</h2><p class="small" style="margin:0">You're signed in as <b>${esc(state.user.name)}</b> (${esc(ROLE_LABEL[state.role])}). Reviews, bank matching, analytics and settings are on the website.</p>
    <a class="btn primary block" href="${LINKS.web}">Open the website</a><button class="btn block" data-act="signOutGo">Sign out and sign in as staff</button></div></section></div>`;
}
function viewDenied(r) {
  return `<div class="empty" style="margin-top:40px">${ICON.warn}<div><b>You don't have access to this page</b></div><div class="small">Your role (${esc(ROLE_LABEL[state.role])}) doesn't include ${esc(ROUTES[r]?.label || "this page")}.</div><button class="btn primary" data-act="go" data-v="${HOME[state.role]}">Go to ${esc(ROUTES[HOME[state.role]].label)}</button></div>`;
}
function svcRows() {
  const lab = { on:["ok","Available"], off:["bad","Not available here"], checking:["","Checking…"], shared:["ok","Shared database"], local:["warn","This browser only"] };
  const row = (name, k, note) => `<div class="row between small"><span>${name}</span><span class="row" style="gap:6px"><span class="dot ${lab[k]?.[0]||""}"></span>${esc(lab[k]?.[1]||k)}</span></div>${note ? `<div class="small muted" style="margin-top:-4px">${note}</div>` : ""}`;
  return row("AI reading (OCR)", svc.ai, svc.ai === "off" ? "Sample photos use pre-read results; your own photos need the key figures typed in." : "")
    + row("Records database", svc.db, svc.db === "local" ? "Open the published page in Claude to share records between staff and owner." : "")
    + row("Photo storage", svc.assets, svc.assets === "off" ? "Small previews are kept with each record instead." : "");
}
function viewSettings() {
  const u = state.user;
  return `<div class="pagehead"><h1 class="page">Settings</h1></div>
    <div class="card"><h3>Appearance</h3>${themeSeg()}<p class="small muted" style="margin:0">System follows this device's light or dark setting.</p></div>
    <div class="card"><h3>Your account</h3><dl class="meta"><dt>Name</dt><dd style="font-family:var(--f-body)">${esc(u.name)}</dd><dt>Email</dt><dd>${esc(u.email)}</dd><dt>Role</dt><dd style="font-family:var(--f-body)">${esc(ROLE_LABEL[u.role])}</dd><dt>Sites</dt><dd style="font-family:var(--f-body)">${esc(u.sites.map(c => `${SITES[c].name} ${SITES[c].state}`).join(", "))}</dd></dl></div>
    ${installCard()}
    <div class="card"><h3>Service status</h3>${svcRows()}<div class="row between small"><span>App build</span><span class="mono">${esc(buildLabel())}</span></div></div>
    <div class="card"><h3>Demo data</h3>
      <p class="small muted" style="margin:0">Read only: nothing is written to Idealpos, the bank or Xero. Sample figures for Truganina 26/11/26 are workshop evidence (not authenticated). Everything else marked Synthetic is made up for the demo.</p>
      <div class="btnrow">${can("demo.load") ? `<button class="btn" data-act="loadDemo">Load synthetic November history</button>` : ""}<button class="btn" data-act="demo" style="color:var(--danger)">Clear data</button></div></div>
    <button class="btn" data-act="signOut" style="color:var(--danger)">${ICON.out} Sign out</button>`;
}

/* ───────────── Account menu, sheets, toast ───────────── */
function openMenu() {
  const u = state.user; closeMenu();
  const host = document.createElement("div"); host.id = "menuHost";
  host.innerHTML = `<div class="menuscrim" data-act="closeMenu"></div><div class="menu" role="menu" aria-label="Account">
    <div class="stack" style="gap:0;padding:4px 6px 6px"><b>${esc(u.name)}</b><span class="small muted">${esc(u.email)}</span><span class="small muted">${esc(ROLE_LABEL[u.role])} · ${esc(u.sites.map(c => SITES[c].name).join(", "))}</span></div>
    ${themeSeg()}
    <div class="sep"></div>
    <button class="mi" role="menuitem" data-act="go" data-v="settings">${ICON.gear} Settings and demo data</button>
    <button class="mi" role="menuitem" data-act="about">${ICON.info} About this proof of concept</button>
    <div class="sep"></div>
    <button class="mi red" role="menuitem" data-act="signOut">${ICON.out} Sign out</button></div>`;
  document.body.appendChild(host);
  host.querySelector(".mi")?.focus();
}
function closeMenu() { $("#menuHost")?.remove(); }
function openSheet(html) { closeMenu(); $("#sheetHost").innerHTML = `<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`; $("#sheetHost .sheet")?.querySelector("button,input,select,textarea")?.focus({ preventScroll:true }); }
function closeSheet() { $("#sheetHost").innerHTML = ""; }
let toastT; function toast(t) { const n = $("#toast"); n.textContent = t; n.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => n.classList.remove("show"), 3200); }

ACT.go = t => go(t.dataset.v);
ACT.home = () => go(HOME[state.role]);
ACT.account = () => $("#menuHost") ? closeMenu() : openMenu();
ACT.closeMenu = () => closeMenu();
ACT.theme = t => { applyTheme(t.dataset.v); document.querySelectorAll(".themeseg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === t.dataset.v)); if (state.route === "analytics") render(); };
ACT.signOut = () => openSheet(`<h2>Sign out?</h2><p class="small" style="margin:0">Anything you have submitted is saved. A half-typed EOS report is kept as a draft on this device.</p><div class="btnrow"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn danger" data-act="signOutGo">Sign out</button></div>`);
function signOutNow() { if (state.eosDirty) saveDraftLocal(); closeSheet(); closeMenu(); try { localStorage.removeItem("pe.session"); } catch {} state.user = null; state.role = null; state.ownerId = null; state.detailId = null; state.eos = null; state.cfgDraft = null; resetCapture(); render(); }
ACT.signOutGo = () => signOutNow();
ACT.about = () => openSheet(`<span class="eyebrow">PQT · UC-01 End-of-Shift Reconciliation · proof of concept · ${esc(buildLabel())}</span><h2>About this app</h2>
  <p class="small" style="margin:0">Staff photograph the shift receipts (EFTPOS Receipts and paid-out slips) and type the EOS report. Every typed figure is compared with the receipts. Differences go back to staff first; anything still different when they submit is flagged to the business owner. Owners review flags, match card and cash settlements against the bank statement (CSV), and see trading analytics.</p>
  <div class="card" style="gap:8px"><h3>Service status</h3>${svcRows()}</div>
  <p class="small muted" style="margin:0">Read only: nothing is written to Idealpos, the bank or Xero. Sign-in uses demo accounts; a real build needs the organisation's sign-in.</p>
  <button class="btn" data-act="closeSheet">Close</button>`);
async function hydrateNames() {
  for (const dd of document.querySelectorAll("#view dd[data-uid]")) { const id = dd.dataset.uid; if (id) dd.textContent = await nameFor(id); }
  for (const sp of document.querySelectorAll("#view [data-uid-name]")) { const id = sp.dataset.uidName; if (id && id !== svc.uid) sp.textContent = await nameFor(id); }
}
