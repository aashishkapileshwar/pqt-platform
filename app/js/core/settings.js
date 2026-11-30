/* Core: business configuration managed by the administrator.
   Settings are versioned: every save is a new version with who, when, why and the list of changes,
   so a loosened tolerance or a new user can always be traced. Values here are proposed until the business owner signs them off. */
(function (root, factory) {
  const P = typeof module === "object" && module.exports ? require("./primitives.js") : root;
  const api = factory(P);
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function (P) {
  const { isNum } = P;
  const ROLES = ["staff", "owner", "admin"];
  const LIMITS = { tillTolerance:[0, 100], varianceMin:[0, 1000], variancePct:[0, 10], windowDay:[0, 14] };
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const clone = o => JSON.parse(JSON.stringify(o));
  const initialsOf = name => String(name || "").replace(/[^A-Za-z ]/g, " ").trim().split(/\s+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase() || "?";

  // seed: { sites:{ CODE:{ name, state, bank:{ account }, tillTolerance? } }, users:[...], tenders:[{ k, lag }], tolerance, varianceMin, variancePct }
  function defaultSettings(seed) {
    const sites = {};
    Object.entries(seed.sites).forEach(([code, s]) => {
      sites[code] = { name:s.name, active:true, tillTolerance:isNum(s.tillTolerance) ? s.tillTolerance : seed.tolerance, bankAccount:s.bank?.account || "" };
    });
    const windows = {}; seed.tenders.forEach(t => { windows[t.k] = [t.lag[0], t.lag[1]]; });
    return { version:0, sites, bank:{ varianceMin:seed.varianceMin, variancePct:seed.variancePct, windows },
      users:seed.users.map(u => ({ id:u.id, name:u.name, initials:u.initials || initialsOf(u.name), email:u.email, role:u.role, sites:[...u.sites], active:u.active !== false })) };
  }

  // A saved version may predate a new site or tender: fill the gaps from the defaults
  function withDefaults(saved, defaults) {
    if (!saved) return clone(defaults);
    const out = clone(saved);
    out.sites = {}; Object.keys(defaults.sites).forEach(c => { out.sites[c] = { ...defaults.sites[c], ...(saved.sites?.[c] || {}) }; });
    out.bank = { ...defaults.bank, ...(saved.bank || {}), windows:{ ...defaults.bank.windows, ...(saved.bank?.windows || {}) } };
    out.users = clone(saved.users || defaults.users);
    return out;
  }

  // versions: [{ version, settings }]. Returns the newest settings, filled from the defaults.
  function currentSettings(versions, defaults) {
    const latest = (versions || []).filter(v => v && isNum(v.version) && v.settings).sort((a, b) => b.version - a.version)[0];
    return latest ? { ...withDefaults(latest.settings, defaults), version:latest.version } : clone(defaults);
  }

  // Returns [{ path, msg }]; empty when the settings can be saved. ctx: { actorId }
  function validateSettings(s, ctx = {}) {
    const errs = [], add = (path, msg) => errs.push({ path, msg });
    const inRange = (v, [lo, hi]) => isNum(v) && v >= lo && v <= hi;
    const codes = Object.keys(s.sites || {});
    codes.forEach(c => {
      const x = s.sites[c], p = `sites.${c}`;
      if (!String(x.name || "").trim()) add(`${p}.name`, "Enter the site name.");
      else if (x.name.length > 40) add(`${p}.name`, "Keep the site name to 40 characters.");
      if (!inRange(x.tillTolerance, LIMITS.tillTolerance)) add(`${p}.tillTolerance`, "Till tolerance must be between $0 and $100.");
      if (/\d[\d\s-]{5,}\d/.test(x.bankAccount || "")) add(`${p}.bankAccount`, "Use a label such as \"Operating account\", not the account number or BSB.");
      else if (String(x.bankAccount || "").length > 60) add(`${p}.bankAccount`, "Keep the account label to 60 characters.");
    });
    if (!codes.some(c => s.sites[c].active)) add("sites", "At least one site must be active.");
    const b = s.bank || {};
    if (!inRange(b.varianceMin, LIMITS.varianceMin)) add("bank.varianceMin", "The dollar band must be between $0 and $1,000.");
    if (!inRange(b.variancePct, LIMITS.variancePct)) add("bank.variancePct", "The percentage band must be between 0% and 10%.");
    Object.entries(b.windows || {}).forEach(([k, w]) => {
      const ok = Array.isArray(w) && w.every(d => Number.isInteger(d) && inRange(d, LIMITS.windowDay));
      if (!ok) add(`bank.windows.${k}`, "Use whole days from 0 to 14.");
      else if (w[0] > w[1]) add(`bank.windows.${k}`, "The first day can't be after the last day.");
    });
    const users = s.users || [], seen = new Map();
    users.forEach((u, i) => {
      const p = `users.${u.id}`;
      if (!String(u.name || "").trim()) add(`${p}.name`, "Enter a name.");
      const email = String(u.email || "").trim().toLowerCase();
      if (!EMAIL.test(email)) add(`${p}.email`, "Enter an email address like name@company.com.");
      else if (seen.has(email)) add(`${p}.email`, "Another user already has this email.");
      seen.set(email, i);
      if (!ROLES.includes(u.role)) add(`${p}.role`, "Choose a role.");
      const sites = (u.sites || []).filter(c => codes.includes(c));
      if (u.role !== "admin" && !sites.length) add(`${p}.sites`, "Give access to at least one site.");
      if ((u.sites || []).some(c => !codes.includes(c))) add(`${p}.sites`, "A site in this list doesn't exist.");
    });
    const active = users.filter(u => u.active !== false);
    if (!active.some(u => u.role === "admin")) add("users", "Keep at least one active administrator.");
    if (!active.some(u => u.role === "owner")) add("users", "Keep at least one active business owner.");
    if (ctx.actorId) {
      const me = users.find(u => u.id === ctx.actorId);
      if (!me || me.role !== "admin" || me.active === false) add(`users.${ctx.actorId}.role`, "You can't remove your own administrator access. Ask another administrator.");
    }
    return errs;
  }

  // Human-readable list of what changed between two settings. ctx: { tenderLabel(k), roleLabel(r) }
  function diffSettings(a, b, ctx = {}) {
    const out = [], tl = ctx.tenderLabel || (k => k), rl = ctx.roleLabel || (r => r);
    const money = v => isNum(v) ? "$" + v.toFixed(2) : "—";
    const win = w => Array.isArray(w) ? `T+${w[0]} to T+${w[1]}` : "—";
    const push = (path, label, from, to) => { if (String(from) !== String(to)) out.push({ path, label, from:String(from), to:String(to) }); };
    Object.keys({ ...a.sites, ...b.sites }).forEach(c => {
      const x = a.sites[c] || {}, y = b.sites[c] || {}, n = y.name || x.name || c;
      push(`sites.${c}.name`, `${c} · Site name`, x.name ?? "—", y.name ?? "—");
      push(`sites.${c}.active`, `${n} · Status`, x.active ? "Active" : "Inactive", y.active ? "Active" : "Inactive");
      push(`sites.${c}.tillTolerance`, `${n} · Till tolerance`, money(x.tillTolerance), money(y.tillTolerance));
      push(`sites.${c}.bankAccount`, `${n} · Bank account label`, x.bankAccount || "—", y.bankAccount || "—");
    });
    push("bank.varianceMin", "Bank variance band · dollars", money(a.bank.varianceMin), money(b.bank.varianceMin));
    push("bank.variancePct", "Bank variance band · percent", `${a.bank.variancePct}%`, `${b.bank.variancePct}%`);
    Object.keys({ ...a.bank.windows, ...b.bank.windows }).forEach(k => push(`bank.windows.${k}`, `Settlement window · ${tl(k)}`, win(a.bank.windows[k]), win(b.bank.windows[k])));
    const ua = new Map(a.users.map(u => [u.id, u])), ub = new Map(b.users.map(u => [u.id, u]));
    const siteList = u => (u.sites || []).slice().sort().join(", ") || "—";
    b.users.forEach(u => {
      const o = ua.get(u.id);
      if (!o) { out.push({ path:`users.${u.id}`, label:`User added · ${u.name}`, from:"—", to:`${u.email}, ${rl(u.role)}, ${siteList(u)}` }); return; }
      push(`users.${u.id}.name`, `${o.name} · Name`, o.name, u.name);
      push(`users.${u.id}.email`, `${u.name} · Email`, o.email, u.email);
      push(`users.${u.id}.role`, `${u.name} · Role`, rl(o.role), rl(u.role));
      push(`users.${u.id}.sites`, `${u.name} · Sites`, siteList(o), siteList(u));
      push(`users.${u.id}.active`, `${u.name} · Access`, o.active !== false ? "Active" : "Suspended", u.active !== false ? "Active" : "Suspended");
    });
    a.users.forEach(u => { if (!ub.has(u.id)) out.push({ path:`users.${u.id}`, label:`User removed · ${u.name}`, from:u.email, to:"—" }); });
    return out;
  }

  // The record kept for each save
  function newVersion(current, next, { note, actor, at, changes }) {
    const text = String(note || "").trim();
    if (!text) { const e = new Error("Add a note that says why the settings changed."); e.code = "note_required"; throw e; }
    if (!changes.length) { const e = new Error("Nothing has changed."); e.code = "no_changes"; throw e; }
    const version = (current.version || 0) + 1;
    const settings = clone(next); settings.version = version;
    return { id:`CFG-${String(version).padStart(4, "0")}`, version, at, by:actor.id, by_name:actor.name || "", note:text, changes, settings };
  }

  return { ROLES, LIMITS, defaultSettings, withDefaults, currentSettings, validateSettings, diffSettings, newVersion, initialsOf };
});
