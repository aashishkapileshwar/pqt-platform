/* ───────────── Adding photos ───────────── */
async function addFiles(files, source, sampleId) {
  const c = state.capture;
  for (const f of files) {
    if (!f || !/^image\//.test(f.type || "image/jpeg")) continue;
    const buf = await f.arrayBuffer();
    const [hash, th] = await Promise.all([sha256(buf), thumbFor(f).catch(() => ({ url:"", w:null, h:null }))]);
    c.photos.push({ blob: f, url: URL.createObjectURL(f), sha256: hash, thumb: th.url, w: th.w, h: th.h, source });
  }
  if (sampleId) c.sampleId = sampleId; else if (source !== "sample") c.sampleId = null;
  render();
}
async function useSample(id) {
  const sm = SAMPLES.find(x => x.id === id); if (!sm) return;
  closeSheet(); toast("Loading sample photo…");
  const c = state.capture; c.photos = []; c.type = sm.type; c.pos = sm.pos;
  try {
    const blobs = await Promise.all(sm.files.map(async f => { const b = await (await fetch(ASSET_BASE + f)).blob(); return new File([b], f.split("/").pop(), { type: b.type || "image/jpeg" }); }));
    await addFiles(blobs, "sample", sm.id);
  } catch { toast("The sample photo could not be loaded."); }
}
function resetCapture(keepType) {
  const c = state.capture;
  state.capture = { stage:"pick", type: keepType ? c.type : "EOS_SHIFT_REPORT", pos: keepType ? c.pos : "", photos:[], sampleId:null, recordId:null, progress:null };
}
const scrollTop = (y = 0) => { const v = $("#view"); if (v) v.scrollTop = y; };

/* ───────────── Staff actions ───────────── */
Object.assign(ACT, {
  scrim: (t, ev) => { if (ev.target === t) closeSheet(); },
  closeSheet: () => closeSheet(),
  pickSite: () => openSheet(`<h2>Choose a site</h2><p class="small muted" style="margin:0">Receipts and the EOS report are captured for the site you choose.</p>
      ${userSites().map(c => SITES[c]).map(x => `<button class="sample" data-act="setSite" data-v="${x.code}" aria-pressed="${x.code === state.site}"><span style="width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:${x.code === state.site ? "var(--accent-soft)" : "var(--surface-2)"};color:var(--accent);flex:none">${x.code === state.site ? ICON.check : TYPE_ICON.EOS_SHIFT_REPORT}</span><span class="grow stack" style="gap:2px"><b>${esc(x.name)} ${esc(x.state)}</b><span class="small muted">${esc(x.columns.join(", "))}</span></span></button>`).join("")}
      <button class="btn" data-act="closeSheet">Cancel</button>`),
  setSite: t => { if (!userSites().includes(t.dataset.v)) return; closeSheet(); setCtx(t.dataset.v, state.date); resetCapture(); state.detailId = null; render(); toast(`${SITES[t.dataset.v].name} ${SITES[t.dataset.v].state} · ${ddmmyy(state.date)}`); },
  ctx: () => openSheet(`<h2>Business date</h2>
      <label class="stack small" style="gap:4px"><span class="muted">Business date</span><input type="date" class="field text" id="ctxDate" value="${esc(state.date)}"></label>
      <div class="btnrow">${userSites().includes(DEMO.site) ? `<button class="btn" data-act="demoKeep">Demo day (Truganina 26/11/26)</button>` : ""}<button class="btn primary" data-act="ctxGo">Apply</button></div>`),
  ctxGo: () => { const d = $("#ctxDate").value || state.date; closeSheet(); setCtx(state.site, d); },
  demoKeep: () => { closeSheet(); if (!userSites().includes(DEMO.site)) return; setCtx(DEMO.site, DEMO.date); toast("Truganina VIC · Thu 26/11/26"); },
  captureFor: t => { resetCapture(); state.capture.type = t.dataset.type; state.capture.pos = t.dataset.pos || ""; state.route = "capture"; state.detailId = null; render(); scrollTop(); },
  type: t => { const c = state.capture; c.type = t.dataset.type; const dt = DOC_TYPES[c.type]; if (!dt.needsPos && !dt.posOptional) c.pos = ""; render(); },
  samples: () => openSheet(`<h2>Sample photos</h2><p class="small muted" style="margin:0">Truganina VIC workshop photos. The paid-out slip is from 25/11/26.</p>
      ${SAMPLES.map(s => `<button class="sample" data-act="useSample" data-id="${s.id}"><img src="${esc(s.files[0])}" alt=""><span class="grow stack" style="gap:2px"><b>${esc(s.label)}</b><span class="small muted">${esc(s.sub)}</span></span></button>`).join("")}
      <button class="btn" data-act="closeSheet">Cancel</button>`),
  useSample: t => useSample(t.dataset.id),
  rmPhoto: t => { const c = state.capture, p = c.photos.splice(+t.dataset.i, 1)[0]; if (p) URL.revokeObjectURL(p.url); if (!c.photos.length) c.sampleId = null; render(); },
  clearPhotos: () => { resetCapture(true); render(); },
  read: () => startRead(),
  dupOk: () => { closeSheet(); state.capture.dupOk = true; return startRead(); },
  stopRead: () => { readCtl?.abort(); },
  retryRead: () => { const c = state.capture, f = state.receipts.find(x => x.id === c.recordId), r = f ? mutable(f) : null; if (r) { c.progress = { now:"read", done:["save"], id:r.id, savedAt: fmtStamp(r.captured_at, SITES[r.site].tz), secs:0 }; render(); runExtraction(r); } },
  toReview: async () => { const c = state.capture, f = state.receipts.find(x => x.id === c.recordId), r = f ? mutable(f) : null; if (r) { r.status = "MANUAL"; r.document_type = r.document_type || c.type; r.key_fields_confirmed = r.key_fields_confirmed || {}; await Store.put("receipts", r).catch(() => {}); } c.stage = "review"; render(); },
  confirm: t => confirmReceipt(t.dataset.id),
  captureNext: () => { resetCapture(); state.route = "capture"; render(); scrollTop(); },
  openRec: t => { closeSheet(); state.detailScroll = $("#view").scrollTop; state.detailId = t.dataset.id; render(); scrollTop(); },
  closeDetail: () => { state.detailId = null; render(); scrollTop(state.detailScroll || 0); },
  demoFill: () => demoFill(),
  runCheck: () => runCheck(),
  toCheck: () => { state.eosStage = "check"; render(); scrollTop(); },
  toForm: () => { state.eosStage = "form"; render(); scrollTop(); },
  goField: t => goField(t.dataset.path),
  saveDraft: () => saveEos("DRAFT"),
  submitEos: () => openSubmit(),
  doSubmit: () => doSubmit(),
  backToPick: () => { state.capture.stage = "pick"; state.capture.progress = null; render(); },
  zeroBlanks: () => { const e = state.eos, s = site(); let n = 0; s.payments.forEach(p => s.columns.forEach(col => { if (!isNum(e.pay[p][col])) { e.pay[p][col] = 0; n++; } })); state.eosDirty = true; saveDraftLocal(); closeSheet(); render(); toast(`Entered 0 in ${n} payment cells`); return openSubmit(); },
  amend: () => { const e = state.eos; e.history = [...(e.history || []), { revision: e.revision || 1, status: e.status, submitted_at: e.submitted_at, total: e.computed?.total ?? null, variance: e.computed?.variance ?? null, flags: e.discrepancies?.length ?? null, review: e.review || null }];
    e.status = "DRAFT"; e.revision = (e.revision || 1) + 1; e.submitted_at = null; e.discrepancies = null; e.owner_review = null; e.review = null; e.checks_run = 0; e.first_check = null; state.eosDirty = true; state.eosStage = "form"; saveDraftLocal(); render(); toast(`Amending · revision ${e.revision}`); }
});

/* ───────────── Clear data (Settings → Clear data) ───────────── */
ACT.demo = () => {
  const n = Object.values(COLLECTIONS).reduce((a, c) => a + state[c.key].length, 0);
  openSheet(`<h2>Clear data</h2><p class="small" style="margin:0">Starts the demo again with no receipts, reports or bank statements.</p>
    ${n ? `<div class="banner warn">${ICON.warn}<div><b>Start fresh?</b> This deletes ${state.receipts.length} receipt${state.receipts.length === 1 ? "" : "s"}, ${state.reports.length} EOS report${state.reports.length === 1 ? "" : "s"} and ${state.statements.length} bank statement${state.statements.length === 1 ? "" : "s"} for every site, including photos and owner notes. It can't be undone.</div></div>` : `<div class="banner info">${ICON.info}<div>There is no saved data.</div></div>`}
    <div class="stack">${n ? `<button class="btn danger block" data-act="demoFresh">Clear all data</button>` : ""}<button class="btn ghost block" data-act="closeSheet">Cancel</button></div>`);
};
ACT.demoFresh = async t => {
  t.disabled = true; t.textContent = "Clearing…";
  const failed = await clearAllData(); closeSheet();
  if (state.role === "staff" && userSites().includes(DEMO.site)) setCtx(DEMO.site, DEMO.date);
  go(HOME[state.role]);
  toast(failed ? `Cleared, but ${failed} item${failed === 1 ? "" : "s"} could not be deleted` : "All data cleared");
};
async function clearAllData() {
  let failed = 0;
  if (Store.db) {
    for (const [name, c] of Object.entries(COLLECTIONS).filter(([, c]) => !c.config)) for (const r of [...state[c.key]]) {
      try { await Store.db.collection(name).doc(r.id).delete(); } catch { failed++; }
      if (name === "receipts" && assetsApi) for (const p of r.photos || []) if (p.asset_id) { try { await assetsApi.delete(p.asset_id); } catch {} }
    }
  }
  // Settings and their change log are kept: clearing demo data must not erase the audit trail
  Object.values(COLLECTIONS).filter(c => !c.config).forEach(c => { state[c.key] = []; });
  if (!Store.db) Store.saveLocal();
  try { Object.keys(localStorage).filter(k => k.startsWith("shiftclose2.draft.") || k.startsWith("shiftclose.draft.")).forEach(k => localStorage.removeItem(k)); } catch {}
  blobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch {} }); blobUrls.clear();
  resetCapture(); state.eos = null; state.eosKey = null; state.eosDirty = false; state.eosStage = "form"; state.detailId = null; state.ownerId = null; state.bankImport = null;
  return failed;
}

/* ───────────── Event wiring ───────────── */
document.addEventListener("click", async ev => {
  const t = ev.target.closest("[data-act],[data-tab]"); if (!t) return;
  if (t.dataset.tab && !t.dataset.act) return go(t.dataset.tab); // older markup: data-tab="eos"
  const fn = ACT[t.dataset.act];
  if (fn) { if (t.tagName === "A") ev.preventDefault(); try { await fn(t, ev); } catch (e) { console.error(e); toast(`Something went wrong (${e?.message || e})`); } }
});
document.addEventListener("keydown", ev => { if (ev.key === "Escape") { if ($("#menuHost")) closeMenu(); else if ($("#sheetHost").innerHTML) closeSheet(); } });

document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.id === "fileCam" || t.id === "fileLib") { const files = [...t.files]; t.value = ""; if (state.capture.stage !== "pick") resetCapture(true); addFiles(files, t.id === "fileCam" ? "camera" : "library"); return; }
  if (t.id === "posSel") { state.capture.pos = t.value; return; }
  const h = CHANGE[t.id] || CHANGE[t.dataset.change]; if (h) h(t, ev);
});
document.addEventListener("input", ev => {
  const t = ev.target;
  if (t.dataset.eos && state.eos) {
    const path = t.dataset.eos, isText = path === "operator" || path === "notes";
    const v = isText ? t.value : (t.value.trim() === "" ? null : parseNum(t.value));
    eosSet(path, v);
    t.classList.toggle("blank", !isText && v === null);
    state.eosDirty = true; recalcEos(); clearTimeout(window.__dr); window.__dr = setTimeout(saveDraftLocal, 500);
  }
  if (t.dataset.reason && state.eos) { state.eos.reasons[t.dataset.reason] = t.value; state.eosDirty = true; clearTimeout(window.__dr); window.__dr = setTimeout(saveDraftLocal, 500); }
  if (t.dataset.kf) t.classList.toggle("blank", t.value.trim() === "");
});
document.addEventListener("dragover", e => { if ($("#drop") || $("#bankDrop")) e.preventDefault(); });
document.addEventListener("drop", e => {
  const f = [...(e.dataTransfer?.files || [])]; if (!f.length) return;
  if ($("#bankDrop")) { e.preventDefault(); return bankFile(f[0]); }
  if ($("#drop")) { e.preventDefault(); addFiles(f, "library"); }
});

/* ───────────── Composition root: plug the adapters into the use-case ports ───────────── */
Ports.repo = Store;
Ports.actor = () => state.user;
Ports.can = can;

// Apply the administrator's latest settings, then make sure the signed-in user still has access
function syncSettings() {
  applySettings(UC.settings());
  if (!state.user) { restoreSession(); return; }
  const u = USERS.find(x => x.id === state.user.id);
  if (!u || u.active === false) { signOutNow(); toast("Your access has changed. Sign in again."); return; }
  if (u.role !== state.role) { setSession(u); return; }
  state.user = u;
}
function onData(reportsChanged) {
  if (!state.user) return;
  if (state.role === "admin" && state.cfgDraft) { renderChrome(); return; } // don't redraw over unsaved settings
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.closest("#view");
  if (state.role !== "staff") { if (!typing) render(); else renderChrome(); return; }
  renderChrome();
  if (state.detailId) return;
  if (state.route === "eos") {
    if (reportsChanged && !state.eosDirty) { state.eos = null; if (!typing) render(); }
    else if (state.eos && state.eosStage === "form" && state.eos.checks_run) refreshFlags();
    return;
  }
  if (state.route === "capture" && state.capture.stage !== "pick") return; // don't disturb an active capture
  if (!typing) render();
}

Store.listener = (ev, d) => {
  if (ev === "full") return toast("This browser's storage is full. Clear data or remove a bank statement.");
  if (ev === "ready") { syncSettings(); return render(); }
  if (ev === "data") { if (d.configChanged) syncSettings(); return onData(d.reportsChanged); }
  render(); // status or capabilities changed
};

/* ───────────── Start ───────────── */
restoreSession();
render();
Store.init(); initCaps(); initPwa();
