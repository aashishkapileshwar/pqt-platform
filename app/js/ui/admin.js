/* Screens: administrator (Sites, Rules, Users, Reading accuracy) and the change log (administrator and owner).
   Edits go into one draft across the three settings pages. Saving needs a note and creates a new version
   through UC.saveSettings, so every change is traceable. The rules themselves are in core/settings.js. */

const cfgClone = o => JSON.parse(JSON.stringify(o));
const cfgView = () => state.cfgDraft || UC.settings();
const cfgDraft = () => { if (!state.cfgDraft) state.cfgDraft = cfgClone(UC.settings()); return state.cfgDraft; };
const cfgChanges = () => state.cfgDraft ? UC.previewSettings(state.cfgDraft).changes : [];
const cfgErr = path => (state.cfgErrors || []).find(e => e.path === path);
const cfgGet = (o, path) => path.split(".").reduce((x, k) => x == null ? undefined : x[k], o);
function cfgSet(o, path, v) { const ps = path.split("."); let x = o; for (let i = 0; i < ps.length - 1; i++) x = x[ps[i]]; x[ps[ps.length - 1]] = v; }
const userPath = (id, f) => `users.${id}.${f}`;
const PROPOSED = '<span class="pill warn">Proposed</span>';

// An input bound to a settings path. kind: text | money | pct | day | email
function cfgField(path, label, kind, opts = {}) {
  const v = opts.value !== undefined ? opts.value : cfgGet(cfgView(), path), e = cfgErr(opts.errPath || path), id = "cf-" + path.replace(/[^A-Za-z0-9]/g, "-");
  const num = kind === "money" || kind === "pct" || kind === "day";
  return `<label class="lbl small">${esc(label)}${opts.hint ? `<span class="muted" style="font-weight:400">${esc(opts.hint)}</span>` : ""}
    <span class="${kind === "money" ? "pre" : kind === "pct" ? "suf" : ""}">${kind === "money" ? "<i>$</i>" : ""}<input class="field ${num ? "num" : "text"}" id="${id}" data-change="cfg" data-path="${esc(path)}" data-kind="${kind}"
      ${num ? 'inputmode="decimal"' : kind === "email" ? 'type="email" inputmode="email" autocomplete="off"' : 'autocomplete="off"'} value="${esc(v ?? "")}" ${e ? `aria-invalid="true" aria-describedby="${id}-e"` : ""}>${kind === "pct" ? "<i>%</i>" : ""}</span>
    ${e ? `<span class="err" id="${id}-e">${esc(e.msg)}</span>` : ""}</label>`;
}
const cfgToggle = (path, label, on) => `<label class="switch"><input type="checkbox" data-change="cfg" data-path="${esc(path)}" data-kind="bool" ${on ? "checked" : ""}><span class="track" aria-hidden="true"></span><span>${esc(label)}</span></label>`;

CHANGE.cfg = t => {
  const d = cfgDraft(), path = t.dataset.path, kind = t.dataset.kind;
  let v;
  if (kind === "bool") v = t.checked;
  else if (kind === "money" || kind === "pct") { const n = parseNum(t.value); v = n === null ? null : round2(n); }
  else if (kind === "day") { const n = parseNum(t.value); v = n === null ? null : n; }
  else v = t.value.trim();
  if (path.startsWith("bank.windows.")) { const [, , k, i] = path.split("."); d.bank.windows[k][+i] = v; }
  else if (path.startsWith("users.")) { const [, id, f] = path.split("."); const u = d.users.find(x => x.id === id); if (!u) return; if (f === "site") { const c = t.dataset.site; u.sites = t.checked ? [...new Set([...u.sites, c])] : u.sites.filter(x => x !== c); } else { u[f] = v; if (f === "name") u.initials = initialsOf(v); } }
  else cfgSet(d, path, v);
  if (state.cfgErrors) state.cfgErrors = UC.previewSettings(d).errors;
  if (!cfgChanges().length) { state.cfgDraft = null; state.cfgErrors = null; }
  // Redraw after focus has moved, then put focus back where the user went (keyboard users tab through the form)
  requestAnimationFrame(() => { const id = document.activeElement?.id, sc = $("#view").scrollTop; render(); $("#view").scrollTop = sc; if (id) document.getElementById(id)?.focus({ preventScroll:true }); });
};

function cfgBar() {
  const ch = cfgChanges(), errs = state.cfgErrors || [];
  if (!ch.length && !state.cfgDraft) return "";
  return `<div class="savebar" role="region" aria-label="Unsaved settings">
    <div class="grow"><b>${ch.length} unsaved change${ch.length === 1 ? "" : "s"}</b><div class="small muted">${errs.length ? `${errs.length} to fix before saving` : "Changes apply once saved. Each save is recorded in the change log."}</div></div>
    <button class="btn sm" data-act="cfgDiscard">Discard</button><button class="btn sm primary" data-act="cfgReview">Review and save</button></div>`;
}
function adminHead(crumb, title, intro) {
  const v = UC.settings().version;
  return `${cfgBar()}<div class="pagehead"><span class="crumb">${esc(crumb)}</span><h1 class="page">${esc(title)}</h1>
    <p class="small muted">${intro} Settings version ${v}${v ? "" : " (the defaults)"}. ${PROPOSED} until the business owner signs them off.</p></div>`;
}
function errorSummary() {
  const errs = state.cfgErrors || []; if (!errs.length) return "";
  return `<div class="banner bad" role="alert">${ICON.warn}<div><b>Fix ${errs.length} thing${errs.length === 1 ? "" : "s"} before saving</b><ul class="small" style="margin:4px 0 0;padding-left:18px">${errs.map(e => `<li>${esc(e.msg)}</li>`).join("")}</ul></div></div>`;
}

/* ── Sites ── */
function viewAdminSites() {
  const s = cfgView(), users = s.users.filter(u => u.active !== false);
  return adminHead("Administration", "Sites", "Service stations in this workspace.") + errorSummary() + Object.keys(SITES).map(code => {
    const x = s.sites[code], t = SITES[code], n = users.filter(u => u.sites.includes(code)).length;
    return `<div class="card">
      <div class="row between wrap"><div><span class="eyebrow">${esc(code)} · ${esc(t.state)}</span><h3>${esc(x.name)}</h3></div>${cfgToggle(`sites.${code}.active`, x.active ? "Active" : "Inactive", x.active)}</div>
      <div class="formgrid">${cfgField(`sites.${code}.name`, "Site name", "text")}${cfgField(`sites.${code}.bankAccount`, "Bank account label", "text", { hint:"A label only. Never the account number or BSB." })}</div>
      <dl class="meta"><dt>Time zone</dt><dd>${esc(t.tz)}</dd><dt>${esc(t.columns.length)} POS columns</dt><dd style="font-family:var(--f-body)">${esc(t.columns.join(", "))}</dd><dt>Fuel grades</dt><dd style="font-family:var(--f-body)">${esc(t.grades.join(", "))}</dd><dt>Payment rows</dt><dd style="font-family:var(--f-body)">${esc(t.payments.join(", "))}</dd><dt>Users with access</dt><dd>${n}</dd></dl>
      <p class="small muted" style="margin:0">POS columns, grades and payment rows come from the site's paper EOS report. Changing them needs a template update, so they can't be edited here.</p></div>`;
  }).join("");
}

/* ── Rules ── */
function viewAdminRules() {
  const s = cfgView(), ex = 10000, band = Math.max(s.bank.varianceMin ?? 0, ex * (s.bank.variancePct ?? 0) / 100);
  return adminHead("Administration", "Rules", "Thresholds the checks use.") + errorSummary() + `
    <div class="card"><h3>Till tolerance</h3><p class="small muted" style="margin:0">How far the payments TOTAL can be from the total sale before the report is flagged to the business owner. Staff entries must still match the receipts to the cent.</p>
      <div class="formgrid">${Object.keys(SITES).map(c => cfgField(`sites.${c}.tillTolerance`, `${s.sites[c].name}`, "money")).join("")}</div></div>
    <div class="card"><h3>Bank matching: variance band</h3><p class="small muted" style="margin:0">A bank credit this close to the expected settlement is shown as a Variance (to explain) rather than unmatched. The band is the larger of the two values.</p>
      <div class="formgrid">${cfgField("bank.varianceMin", "Dollars", "money")}${cfgField("bank.variancePct", "Percent of the expected amount", "pct")}</div>
      <p class="small muted" style="margin:0">Example: for an expected ${esc(fmtMoney(ex))}, a credit within ${esc(isNum(band) ? fmtMoney(band) : "—")} is a Variance.</p></div>
    <div class="card"><h3>Settlement windows</h3><p class="small muted" style="margin:0">Days after the business date when the bank credit can arrive (T+0 is the business date). After the last day, a missing credit shows as Not received.</p>
      <div class="tbl"><table><caption class="visually-hidden">Settlement windows by tender</caption><thead><tr><th>Tender</th><th>First day (T+)</th><th>Last day (T+)</th></tr></thead><tbody>
        ${TENDERS.map(t => { const w = s.bank.windows[t.k] || t.lag, e = cfgErr(`bank.windows.${t.k}`);
          const inp = i => `<input class="field num" style="max-width:90px" inputmode="numeric" aria-label="${esc(t.label)} ${i ? "last" : "first"} day" data-change="cfg" data-path="bank.windows.${t.k}.${i}" data-kind="day" value="${esc(w[i] ?? "")}" ${e ? 'aria-invalid="true"' : ""}>`;
          return `<tr><td><b>${esc(t.label)}</b>${e ? `<div class="err">${esc(e.msg)}</div>` : ""}</td><td>${inp(0)}</td><td>${inp(1)}</td></tr>`; }).join("")}
      </tbody></table></div></div>
    <div class="card"><h3>Fixed rules</h3><ul class="small" style="margin:0;padding-left:18px">
      <li>A blank is "not provided", never $0. A missing source can't be marked reconciled.</li>
      <li>Staff entries must match the receipt to the cent.</li>
      <li>Bank matches are rules, not AI. Each one points to the statement lines it used.</li>
      <li>${esc(BANK_NOT_MATCHED)}</li>
      <li>One bank account per site.</li></ul></div>`;
}

/* ── Users ── */
function viewAdminUsers() {
  const s = cfgView(), saved = new Set(UC.settings().users.map(u => u.id)), codes = Object.keys(SITES);
  const card = u => {
    const isMe = u.id === state.user.id, isNew = !saved.has(u.id), off = u.active === false;
    return `<div class="card ${off ? "dim" : ""}">
      <div class="row between wrap"><div class="row" style="gap:10px"><span class="ini lg">${esc(u.initials || initialsOf(u.name))}</span><div><b>${esc(u.name || "New user")}</b>${isMe ? ' <span class="pill">You</span>' : ""}${isNew ? ' <span class="pill accent">New</span>' : ""}<div class="small muted">${esc(ROLE_LABEL[u.role] || "")}${off ? " · Suspended" : ""}</div></div></div>
        ${isNew ? `<button class="btn sm ghost" data-act="cfgUserDrop" data-id="${esc(u.id)}" style="color:var(--danger)">Remove</button>` : isMe ? "" : cfgToggle(userPath(u.id, "active"), off ? "Suspended" : "Active", !off)}</div>
      <div class="formgrid">${cfgField(userPath(u.id, "name"), "Name", "text", { value:u.name })}${cfgField(userPath(u.id, "email"), "Work email", "email", { value:u.email })}
        <label class="lbl small">Role<select class="field" data-change="cfg" data-path="${esc(userPath(u.id, "role"))}" data-kind="text" ${cfgErr(userPath(u.id, "role")) ? 'aria-invalid="true"' : ""}>${ROLES.map(r => `<option value="${r}" ${u.role === r ? "selected" : ""}>${esc(ROLE_LABEL[r])}</option>`).join("")}</select>${cfgErr(userPath(u.id, "role")) ? `<span class="err">${esc(cfgErr(userPath(u.id, "role")).msg)}</span>` : ""}</label></div>
      <fieldset class="sites"><legend class="small">Sites</legend>${codes.map(c => `<label class="sitepick"><input type="checkbox" data-change="cfg" data-path="${esc(userPath(u.id, "site"))}" data-site="${c}" data-kind="bool" ${u.sites.includes(c) ? "checked" : ""}>${esc(s.sites[c].name)}</label>`).join("")}
        ${cfgErr(userPath(u.id, "sites")) ? `<span class="err">${esc(cfgErr(userPath(u.id, "sites")).msg)}</span>` : ""}</fieldset>
      <p class="small muted" style="margin:0">${esc({ staff:"Captures receipts and submits the EOS report for these sites.", owner:"Reviews reports, matches the bank and sees analytics for these sites.", admin:"Manages sites, rules and users. Doesn't see shift or bank figures." }[u.role] || "")}</p></div>`;
  };
  const list = s.users.slice().sort((a, b) => (a.active === false) - (b.active === false) || ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name));
  return adminHead("Administration", "Users", "Who can sign in, their role and their sites.") + errorSummary() + `
    <div class="row between wrap"><span class="small muted">${s.users.filter(u => u.active !== false).length} active, ${s.users.filter(u => u.active === false).length} suspended. Users are suspended, not deleted, so their past actions stay traceable.</span><button class="btn primary sm" data-act="cfgUserAdd">${ICON.plus} Add user</button></div>
    ${list.map(card).join("")}
    <div class="note-proto"><b>Demo sign-in.</b> Any password works and nothing is sent anywhere. A real build would use the organisation's sign-in (for example Microsoft 365 or Google), and these users would come from that directory.</div>`;
}
ACT.cfgUserAdd = () => { const d = cfgDraft(); d.users.unshift({ id:"u-" + Date.now().toString(36), name:"", initials:"?", email:"", role:"staff", sites:[], active:true }); render(); setTimeout(() => $("#view input[data-path$='.name']")?.focus(), 0); };
ACT.cfgUserDrop = t => { const d = cfgDraft(); d.users = d.users.filter(u => u.id !== t.dataset.id); if (state.cfgErrors) state.cfgErrors = UC.previewSettings(d).errors; if (!cfgChanges().length) { state.cfgDraft = null; state.cfgErrors = null; } render(); };
ACT.cfgDiscard = () => { state.cfgDraft = null; state.cfgErrors = null; render(); toast("Changes discarded"); };
ACT.cfgReview = () => {
  const { errors, changes } = UC.previewSettings(state.cfgDraft);
  if (errors.length) { state.cfgErrors = errors; render(); $("#view").scrollTop = 0; toast(`Fix ${errors.length} thing${errors.length === 1 ? "" : "s"} first`); return; }
  openSheet(`<h2>Save ${changes.length} change${changes.length === 1 ? "" : "s"}?</h2>
    <div class="stack" style="gap:6px;max-height:40vh;overflow:auto">${changes.map(c => `<div class="chg"><b class="small">${esc(c.label)}</b><div class="small"><span class="muted">${esc(c.from)}</span> → <b>${esc(c.to)}</b></div></div>`).join("")}</div>
    <label class="lbl small">Why (required)<textarea class="field text" id="cfgNote" rows="3" placeholder="For example: owner agreed ±$10 for Wee Waa while the coin counter is replaced"></textarea></label>
    <p class="small muted" style="margin:0">Saved as version ${UC.settings().version + 1}. The change log keeps who, when, why and every change.</p>
    <div class="btnrow"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="cfgSave">Save</button></div>`);
};
ACT.cfgSave = async t => {
  const note = ($("#cfgNote")?.value || "").trim();
  if (!note) { $("#cfgNote").setAttribute("aria-invalid", "true"); toast("Add a note that says why"); return; }
  t.disabled = true;
  try { const doc = await UC.saveSettings(state.cfgDraft, note); state.cfgDraft = null; state.cfgErrors = null; closeSheet(); syncSettings(); render(); toast(`Saved as version ${doc.version}`); }
  catch (e) { t.disabled = false; if (e.code === "invalid") { state.cfgErrors = e.details; closeSheet(); render(); } toast(e.message || `Could not save (${e?.code || "error"})`); }
};

/* ── Reading accuracy (OCR review) ── */
function viewAccuracy() {
  const a = UC.readingAccuracy(), pct = v => v === null ? "—" : v + "%";
  const head = `<div class="pagehead"><span class="crumb">Quality</span><h1 class="page">Reading accuracy</h1><p class="small muted">How often staff corrected the figures the AI read from a receipt before confirming them. A low score for one field points to a receipt layout the reader struggles with.</p></div>`;
  if (!a.docs) return head + `<div class="empty">${ICON.scan}<div><b>No confirmed AI readings yet</b></div><div class="small">This fills in as staff capture receipts, the AI reads them and staff confirm the figures. Sample photos use pre-read results, so confirming them counts too.</div></div>`;
  return head + `<div class="kpis">
      <div class="kpi"><span class="k">Receipts confirmed</span><span class="v">${a.docs}</span><span class="s">Read by AI, then checked by staff</span></div>
      <div class="kpi"><span class="k">Fields read</span><span class="v">${a.read}</span><span class="s">Values the AI returned</span></div>
      <div class="kpi"><span class="k">Corrected by staff</span><span class="v" style="color:${a.corrected ? "var(--warn)" : "inherit"}">${a.corrected}</span><span class="s">Changed before confirming</span></div>
      <div class="kpi"><span class="k">Field accuracy</span><span class="v">${pct(a.accuracy)}</span><span class="s">Fields not corrected</span></div></div>
    <div class="two">
      <div class="card"><h3>By receipt type</h3><div class="tbl"><table><thead><tr><th>Type</th><th class="n">Receipts</th><th class="n">Fields</th><th class="n">Corrected</th><th class="n">Accuracy</th></tr></thead><tbody>
        ${a.byType.map(r => `<tr><td>${esc(typeLabel(r.type))}</td><td class="n">${r.docs}</td><td class="n">${r.read}</td><td class="n">${r.corrected}</td><td class="n">${pct(r.accuracy)}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="card"><h3>Fields corrected most</h3><div class="tbl"><table><thead><tr><th>Field</th><th class="n">Read</th><th class="n">Corrected</th><th class="n">Accuracy</th></tr></thead><tbody>
        ${a.byField.slice(0, 10).map(r => `<tr><td>${esc(KF_LABEL[r.field] || r.field)}</td><td class="n">${r.read}</td><td class="n">${r.corrected}</td><td class="n">${pct(r.accuracy)}</td></tr>`).join("")}</tbody></table></div></div></div>
    <div class="card"><h3>Recent corrections</h3>${a.corrections.length ? `<div class="tbl"><table><thead><tr><th>Date</th><th>Site</th><th>Receipt</th><th>Field</th><th>AI read</th><th>Confirmed</th></tr></thead><tbody>
      ${a.corrections.slice(-20).reverse().map(c => `<tr><td class="m">${esc(ddmmyy(c.date))}</td><td>${esc(SITES[c.site]?.name || c.site)}</td><td class="small">${esc(typeLabel(c.type))}</td><td>${esc(KF_LABEL[c.field] || c.field)}</td><td class="m">${esc(c.read)}</td><td class="m">${esc(c.confirmed ?? "blank")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="small" style="margin:0">No corrections: every field was confirmed as read.</p>`}</div>
    <div class="note-proto">Receipt images and staff names aren't shown here. Sensitive details (ABN, addresses, card numbers) are removed before figures are saved.</div>`;
}

/* ── Change log (administrator and owner) ── */
function viewChangeLog() {
  const h = UC.settingsHistory(), cur = UC.settings();
  const head = `<div class="pagehead"><span class="crumb">Governance</span><h1 class="page">Change log</h1><p class="small muted">Every change to sites, rules and users: who made it, when and why. Changes can't be edited or deleted. Clearing demo data keeps this log.</p></div>`;
  const summary = `<div class="card"><h3>In use now: version ${cur.version}${cur.version ? "" : " (defaults)"}</h3><dl class="meta">
    ${Object.keys(SITES).map(c => `<dt>${esc(cur.sites[c].name)}</dt><dd>±${esc(fmtMoney(cur.sites[c].tillTolerance))} till${cur.sites[c].active ? "" : " · inactive"}</dd>`).join("")}
    <dt>Bank variance band</dt><dd>${esc(fmtMoney(cur.bank.varianceMin))} or ${esc(String(cur.bank.variancePct))}%</dd>
    <dt>Settlement windows</dt><dd style="font-family:var(--f-body)">${esc(TENDERS.map(t => `${t.label} T+${t.lag[0]}–${t.lag[1]}`).join(" · "))}</dd>
    <dt>Users</dt><dd>${cur.users.filter(u => u.active !== false).length} active</dd></dl>${PROPOSED}</div>`;
  if (!h.length) return head + summary + `<div class="empty">${ICON.history}<div><b>No changes yet</b></div><div class="small">The app is using the default settings.${can("admin.config") ? " Change them under Sites, Rules or Users." : ""}</div></div>`;
  return head + summary + `<div class="timeline">${h.map(v => `<div class="ev"><span class="d"></span><div class="grow">
      <b>Version ${v.version}</b> · ${esc(v.by_name || "Administrator")} · ${esc(fmtStamp(v.at, "Australia/Melbourne"))}
      <div class="small">${esc(v.note)}</div>
      <div class="stack" style="gap:4px;margin-top:6px">${(v.changes || []).map(c => `<div class="chg small"><b>${esc(c.label)}</b>: <span class="muted">${esc(c.from)}</span> → ${esc(c.to)}</div>`).join("")}</div></div></div>`).join("")}</div>`;
}
