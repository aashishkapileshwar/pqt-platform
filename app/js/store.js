/* ───────────── State ───────────── */
// Rows from the shared database can be read-only: work on plain copies
const mutable = o => { try { return structuredClone(o); } catch { return JSON.parse(JSON.stringify(o)); } };
const state = {
  user:null, role:null, route:"today", site:"TRU", date:null,
  receipts:[], reports:[], statements:[], bankNotes:[], loaded:false,
  capture:{ stage:"pick", type:"EOS_SHIFT_REPORT", pos:"", photos:[], sampleId:null, recordId:null, progress:null },
  detailId:null, eos:null, eosKey:null, eosStage:"form",
  // owner
  ownerId:null, ownerTab:"shift", ownerFilter:"review", ownerSite:"ALL", reportsView:"list", calMonth:null,
  ovDate:null, bankSite:"TRU", bankFilter:"issues", bankImport:null,
  an:{ site:"ALL", range:"30", from:null, to:null }
};
state.date = todayIn(SITES[state.site].tz);
try { const p = JSON.parse(localStorage.getItem("shiftclose.ctx") || "null"); if (p && SITES[p.site]) { state.site = p.site; state.date = p.date || state.date; } } catch {}
const svc = { ai:"checking", aiImages:false, maxImages:20, db:"checking", assets:"checking", downloads:false, user:null, uid:null };
let sampleFn = null, assetsApi = null, userApi = null, downloadsApi = null;
const blobUrls = new Map(); // photo id -> object URL for this session
let dataVer = 0; // bumps on every data change; derived views (bank matching) cache on it

/* ───────────── Storage: shared database when available, this browser otherwise ─────────────
   Collections map to arrays on `state`. Add a collection here and it is loaded, saved and cleared everywhere. */
const COLLECTIONS = {
  receipts:        { key:"receipts",   order:"captured_at", limit:600 },
  eos_reports:     { key:"reports",    order:"updated_at",  limit:600, reports:true },
  bank_statements: { key:"statements", order:"uploaded_at", limit:100 },
  bank_notes:      { key:"bankNotes",  order:"at",          limit:500 }
};
const Store = {
  db:null, mode:"connecting",
  async init() {
    let db = null;
    try { db = window.claude?.use ? await window.claude.use("db") : null; } catch { db = null; }
    if (db) { this.db = db; this.mode = "shared"; svc.db = "shared"; this.subscribe(); }
    else { this.mode = "local"; svc.db = "local"; this.loadLocal(); }
    render();
  },
  subscribe() {
    const timer = setTimeout(() => { if (!state.loaded) { state.loadSlow = true; render(); } }, 10000);
    const onErr = e => { clearTimeout(timer); state.loadError = e?.code || "unavailable"; render(); };
    let first = 0;
    Object.entries(COLLECTIONS).forEach(([name, c]) => {
      this.db.collection(name).orderBy(c.order, "desc").limit(c.limit).onSnapshot(s => {
        clearTimeout(timer);
        state[c.key] = s.docs.map(d => d.data()).filter(Boolean).map(mutable);
        if (!state.loaded && ++first >= 2) { state.loaded = true; state.loadSlow = false; }
        onData(!!c.reports, name);
      }, onErr);
    });
  },
  loadLocal() {
    try {
      const d = JSON.parse(localStorage.getItem("shiftclose.records") || "null");
      if (d) Object.values(COLLECTIONS).forEach(c => { state[c.key] = d[c.key] || []; });
    } catch {}
    state.loaded = true; dataVer++;
  },
  saveLocal() {
    const d = {}; Object.values(COLLECTIONS).forEach(c => { d[c.key] = state[c.key]; });
    try { localStorage.setItem("shiftclose.records", JSON.stringify(d)); }
    catch { toast("This browser's storage is full. Clear data or remove a bank statement."); }
  },
  list(coll) { return state[COLLECTIONS[coll].key]; },
  async put(coll, doc, opts = {}) {
    const list = this.list(coll);
    dataVer++;
    const upsert = () => { const i = list.findIndex(x => x.id === doc.id); if (i >= 0) list[i] = doc; else list.unshift(doc); };
    if (this.db) {
      try { await this.db.collection(coll).doc(doc.id).set(doc); }
      catch (e) {
        if (e?.code === "unavailable") { await new Promise(r => setTimeout(r, 600 + Math.random()*600)); await this.db.collection(coll).doc(doc.id).set(doc); }
        else throw e;
      }
      upsert(); // keep the local copy fresh until the snapshot arrives
    } else {
      upsert(); if (!opts.defer) { this.saveLocal(); onData(!!COLLECTIONS[coll].reports, coll); }
    }
  },
  async remove(coll, id) {
    dataVer++;
    if (this.db) await this.db.collection(coll).doc(id).delete();
    const c = COLLECTIONS[coll]; state[c.key] = state[c.key].filter(x => x.id !== id);
    if (!this.db) this.saveLocal();
    onData(!!c.reports, coll);
  },
  flush() { if (!this.db) { this.saveLocal(); onData(true); } }
};
function onData(reportsChanged) {
  dataVer++;
  if (!state.user) return;
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.closest("#view");
  if (state.role === "owner") { if (!typing) render(); else renderChrome(); return; }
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

/* ───────────── Capabilities ───────────── */
async function initCaps() {
  const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
  const [s, a, u, dl] = await Promise.all([use("sample"), use("assets"), use("user"), use("downloads")]);
  sampleFn = s; assetsApi = a; userApi = u; downloadsApi = dl;
  if (s) {
    const lim = await s.limits().catch(() => null);
    svc.aiImages = !!lim?.images; svc.maxImages = lim?.images?.maxCount || 20;
    svc.ai = svc.aiImages ? "on" : "off";
  } else svc.ai = "off";
  svc.assets = a ? "on" : "off";
  svc.downloads = !!dl;
  if (u) { try { svc.uid = await u.id(); } catch {} }
  render();
}
async function nameFor(id) {
  if (!id) return "Unknown";
  if (!userApi) return id === svc.uid ? "You" : "Staff member";
  try { const ps = await userApi.profiles([id]); return (ps[id]?.name) || (id === svc.uid ? "You" : "Staff member"); } catch { return "Staff member"; }
}
// Save a generated file: the viewer's download capability inside Claude, a plain link elsewhere
async function saveFile(filename, text, type = "text/csv") {
  const blob = new Blob([text], { type });
  if (downloadsApi) { try { await downloadsApi.save({ filename, data: blob }); return true; } catch (e) { if (e?.code === "dismissed" || e?.code === "declined") return false; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true;
}
