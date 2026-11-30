function blankEos() {
  const s = site(), p = {}, lit = {}, d = {};
  s.payments.forEach(x => { p[x] = {}; s.columns.forEach(c => p[x][c] = null); });
  s.grades.forEach(g => lit[g] = null);
  s.columns.forEach(c => d[c] = null);
  return { id:null, kind:"eos_report", site:s.code, business_date:state.date, status:"DRAFT", revision:1, operator:"", notes:"",
    sales:{ total:null, fuel:null, shop:null, litres:null }, litres:lit, pay:p, drive_off:d, reasons:{}, checks_run:0, first_check:null, computed:{} };
}
function upgradeEos(e) { // reports saved by v0.1 have a different shape
  const s = SITES[e.site] || site();
  e.reasons = e.reasons || {}; e.drive_off = e.drive_off || {}; e.sales = e.sales || {}; e.pay = e.pay || {};
  if (!e.litres) { e.litres = {}; s.grades.forEach(g => e.litres[g] = e.grades?.[g]?.pos_litres ?? null); }
  s.payments.forEach(p => { e.pay[p] = e.pay[p] || {}; s.columns.forEach(c => { if (!(c in e.pay[p])) e.pay[p][c] = null; }); });
  return e;
}
function ensureEos() {
  const key = state.site + "|" + state.date;
  if (state.eos && state.eosKey === key) return state.eos;
  const ex = dayReport();
  let e = ex ? JSON.parse(JSON.stringify(ex)) : null;
  if (!e) { try { const d = JSON.parse(localStorage.getItem("shiftclose2.draft." + key) || "null"); if (d) e = d; } catch {} }
  state.eos = upgradeEos(e || blankEos()); state.eosKey = key; state.eosDirty = false;
  state.eosBase = eosValues(SITES[state.eos.site], state.eos); // starting point for the change history
  state.eosStage = state.eos.status === "DRAFT" ? "form" : "check";
  return state.eos;
}
/* ── Change history (rules in core/audit.js): changed figures, checks, saves and the submission ── */
const auditActor = () => ({ id:state.user?.id || svc.uid || null, name:state.user?.name || "" });
function eosAudit(action = "edit") {
  const e = state.eos; if (!e || e.status !== "DRAFT") return 0;
  const now = eosValues(SITES[e.site], e);
  const ch = auditChanges(state.eosBase || {}, now, { actor:auditActor(), at:new Date().toISOString(), action, phase:e.checks_run ? "after_check" : "before_check" });
  if (ch.length) e.audit = [...(e.audit || []), ...ch];
  state.eosBase = now;
  return ch.length;
}
function eosEvent(action, detail) { const e = state.eos; if (!e) return; eosAudit(); e.audit = [...(e.audit || []), auditEvent(action, detail, { actor:auditActor(), at:new Date().toISOString() })]; }
function fld(path, v, opts = {}) {
  const locked = state.eos.status !== "DRAFT";
  if (isNum(v)) v = v.toFixed(2);
  return `<input class="field ${opts.text ? "text" : ""}" data-eos="${esc(path)}" value="${esc(v ?? "")}" ${opts.text ? "" : 'inputmode="decimal"'} placeholder="${esc(opts.ph ?? "—")}" ${locked ? "disabled" : ""} aria-label="${esc(opts.label || path)}">`;
}
function viewEos() {
  const e = ensureEos();
  if (state.eosStage === "check") return viewCheck();
  const s = site(), locked = e.status !== "DRAFT", cols = s.columns;
  const isDemo = state.site === DEMO.site && state.date === DEMO.date;
  const nRec = dayReceipts().filter(r => ["READ","CONFIRMED","MANUAL"].includes(r.status)).length;
  return `
    <div class="stack" style="gap:4px"><span class="eyebrow">Step 2 · Daily Reconciliation Report</span><h2 style="font-size:24px">EOS report</h2>
      <p class="small muted" style="margin:0">${esc(s.name)} ${esc(s.state)} · ${esc(dayName(e.business_date))} ${esc(ddmmyy(e.business_date))}. Type the figures from your paperwork, then check them against the receipts.</p></div>
    ${e.id ? `<div class="row between small"><span class="mono">${esc(e.id)} · rev ${e.revision || 1}</span>${reportPill(e)}</div>` : ""}
    ${!locked && !nRec ? `<div class="banner warn">${ICON.warn}<div class="grow">No receipts captured for this day yet, so there is nothing to check your figures against.<div style="margin-top:8px"><button class="btn sm" data-tab="capture">Capture receipts</button></div></div></div>` : ""}
    ${!locked && isDemo ? `<div class="banner info">${ICON.sparkle}<div class="grow"><b>Demo:</b> type in the paper figures for 26/11/26, with two deliberate typing errors.<div style="margin-top:8px"><button class="btn sm" data-act="demoFill">Type demo entries</button></div></div></div>` : ""}
    ${e.checks_run && !locked ? `<div class="banner" id="flagNote"></div>` : ""}
    <div class="card formsec">
      <h3>Sales</h3>
      <div class="kf">
        <label>Total sale $</label>${fld("sales|total", e.sales.total, { label:"Total sale" })}
        <label>Fuel sale $</label>${fld("sales|fuel", e.sales.fuel, { label:"Fuel sale" })}
        <label>Shop sale $</label>${fld("sales|shop", e.sales.shop, { label:"Shop sale" })}
        <label>Total litres sold</label>${fld("sales|litres", e.sales.litres, { label:"Total litres sold" })}
      </div>
      <div class="ck info" id="ckFS"></div>
    </div>
    <div class="card formsec">
      <div class="row between"><h3>Litres by grade</h3><span class="small muted">from the POS</span></div>
      <div class="kf">${s.grades.map(g => `<label>${esc(g)}</label>${fld(`litres|${g}`, e.litres[g], { label:`${g} litres` })}`).join("")}</div>
    </div>
    <div class="card formsec">
      <div class="row between"><h3>Payments</h3><span class="small muted">$</span></div>
      <div class="paygrid" style="--cols:${cols.length}">
        <span class="hd">Type</span>${cols.map(c => `<span class="hd">${esc(c)}</span>`).join("")}<span class="hd">Total</span>
        ${s.payments.map(p => `<span class="lb">${esc(p)}${p === "Paid In" ? "<small>subtracted</small>" : p === "Paid Out" ? "<small>cash from till</small>" : ""}</span>${cols.map(c => fld(`pay|${p}|${c}`, e.pay[p]?.[c], { label:`${p} ${c}` })).join("")}<span class="tot" id="rt-${esc(p)}">—</span>`).join("")}
        <span class="lb sum">TOTAL</span>${cols.map(c => `<span class="tot sum" id="ct-${esc(c)}">—</span>`).join("")}<span class="tot sum" id="gt">—</span>
        <span class="lb">Drive off</span>${cols.map(c => fld(`drive|${c}`, e.drive_off?.[c], { label:`Drive off ${c}` })).join("")}<span class="tot" id="dt">—</span>
      </div>
      <div class="varbox none" id="varbox"><div><div class="eyebrow" style="color:inherit">Variance</div><div class="small" id="varnote">Enter total sale and payments</div></div><div class="bigfig" id="varfig">—</div></div>
      <p class="small muted" style="margin:0">TOTAL = all payment rows + paid out + safe drop − paid in. Variance = TOTAL − total sale. Proposed tolerance ±${fmtMoney(tillTol(state.site))}.</p>
    </div>
    <div class="card formsec">
      <h3>Notes</h3>
      <textarea class="field text" data-eos="notes" rows="3" placeholder="Anything the business owner should know" ${locked ? "disabled" : ""} style="min-height:80px">${esc(e.notes || "")}</textarea>
    </div>
    ${!locked ? `<div class="stickybar"><button class="btn" data-act="saveDraft">Save draft</button><button class="btn primary" data-act="runCheck">${ICON.check} Check figures</button></div>`
      : `<div class="stickybar"><button class="btn primary" data-act="toCheck">Back to results</button></div>`}`;
}
function eosGet(path) { const e = state.eos, [a,b,c] = path.split("|");
  if (a === "operator" || a === "notes") return e[a];
  if (a === "drive") return e.drive_off[b];
  if (a === "sales") return e.sales[b];
  if (a === "litres") return e.litres[b];
  if (a === "pay") return e.pay[b][c]; }
function eosSet(path, v) { const e = state.eos, [a,b,c] = path.split("|");
  if (a === "operator" || a === "notes") e[a] = v;
  else if (a === "drive") e.drive_off[b] = v;
  else if (a === "sales") e.sales[b] = v;
  else if (a === "litres") e.litres[b] = v;
  else if (a === "pay") e.pay[b][c] = v; }
// The till rules live in core/eos-rules.js
const computeEos = e => tillTotals(SITES[e.site], e);
function recalcEos() {
  const e = state.eos; if (!e) return; const s = SITES[e.site], r = computeEos(e);
  const set = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
  s.payments.forEach(p => set("rt-" + p, isNum(r.rowTotals[p]) ? fmtNum(r.rowTotals[p]) : "—"));
  s.columns.forEach(c => set("ct-" + c, isNum(r.colTotals[c]) ? fmtNum(r.colTotals[c]) : "—"));
  set("gt", isNum(r.grand) ? fmtNum(r.grand) : "—"); set("dt", isNum(r.driveTotal) ? fmtNum(r.driveTotal) : "—");
  const vb = $("#varbox");
  if (vb) {
    const v = r.variance;
    vb.className = "varbox " + (tillBand(v, tillTol(e.site)) || "none");
    set("varfig", isNum(v) ? signed(v) : "—");
    set("varnote", !isNum(v) ? "Enter total sale and payments" : v === 0 ? "Balanced" : `${v > 0 ? "Over" : "Short"} · ${withinTolerance(v, tillTol(e.site)) ? "within" : "outside"} ±${fmtMoney(tillTol(e.site))}`);
  }
  const ck = $("#ckFS");
  if (ck) { const f = e.sales.fuel, sh = e.sales.shop, t = e.sales.total;
    if ([f,sh,t].every(isNum)) { const ok = Math.abs(round2(f + sh) - t) < 0.015; ck.className = "ck " + (ok ? "ok" : "bad");
      ck.innerHTML = `<span class="i">${ok ? ICON.check : ICON.x}</span><div><div>Fuel + shop ${ok ? "equals" : "does not equal"} total sale</div><div class="d">${fmtMoney(f)} + ${fmtMoney(sh)} = ${fmtMoney(round2(f+sh))}</div></div>`; }
    else { ck.className = "ck info"; ck.innerHTML = `<span class="i">${ICON.dash}</span><div class="muted">Fuel + shop will be checked against total sale</div>`; } }
  e.computed = { row_totals:r.rowTotals, col_totals:r.colTotals, total:r.grand, variance:r.variance, drive_off_total:r.driveTotal, blanks:r.blanks.length };
  if (e.checks_run && e.status === "DRAFT") refreshFlags();
  return r;
}
function refreshFlags() {
  const e = state.eos; if (!e) return;
  const c = compareEos(e), paths = new Set(c.entryDiffs.filter(d => d.path).map(d => d.path));
  document.querySelectorAll("#view [data-eos]").forEach(i => i.classList.toggle("flag", paths.has(i.dataset.eos)));
  const n = $("#flagNote"); if (!n) return;
  const k = c.entryDiffs.length;
  n.className = "banner " + (k ? "warn" : "ok");
  n.innerHTML = k ? `${ICON.warn}<div class="grow"><b>${k} entr${k === 1 ? "y differs" : "ies differ"} from the receipts</b>, marked in red. Fix ${k === 1 ? "it" : "them"} and check again.<div style="margin-top:8px"><button class="btn sm" data-act="toCheck">See the differences</button></div></div>`
    : `${ICON.check}<div class="grow">Your entries now match the receipts. Run the check again to continue.</div>`;
}

/* ───────────── Comparison: staff entries vs receipts (rules, not AI) ───────────── */
function usableReceipts(siteCode, date) { return state.receipts.filter(r => r.site === siteCode && r.business_date === date && ["READ","CONFIRMED","MANUAL"].includes(r.status)); }
function colOf(r, s) { const n = posNo(rPos(r) || kfOf(r).pos_terminal); return s.columns.find(c => posNo(c) === n) || null; }
const preferred = (a, b) => ((b.status === "CONFIRMED") - (a.status === "CONFIRMED")) || (b.captured_at || "").localeCompare(a.captured_at || "");
function normDt(v) {
  if (!v) return null; const t = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(t)) return t.replace(" ", "T").slice(0, 19).padEnd(19, ":00").slice(0, 19);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t + "T12:00:00";
  const d = new Date(t); if (isNaN(d)) return null;
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
const fmtDt = iso => iso ? `${ddmmyy(iso.slice(0,10))} ${iso.slice(11,16)}` : "—";
const fmtVal = (v, unit) => !isNum(v) ? "—" : unit === "L" ? `${fmtNum(v)} L` : fmtMoney(v);
const fmtDiff = (v, unit) => !isNum(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + (unit === "L" ? `${fmtNum(Math.abs(v))} L` : "$" + fmtNum(Math.abs(v)));
function compareEos(e) {
  const s = SITES[e.site], rs = usableReceipts(e.site, e.business_date), items = [];
  const near = (a, b) => Math.abs(a - b) <= MATCH_TOL;
  const add = o => items.push(o);
  const cmp = o => {
    const en = o.entered, ex = o.expected;
    if (!isNum(ex)) { if (isNum(en) && en !== 0) add({ ...o, group:"entry", status:"diff", expected:null, diff:null, note:`You entered a figure, but ${o.srcLabel || "the receipt"} shows none.` }); return; }
    if (!isNum(en)) { add({ ...o, group:"entry", status:"diff", diff:null, note:"Not entered. A blank is not the same as $0." }); return; }
    add({ ...o, group:"entry", status: near(en, ex) ? "match" : "diff", diff: round2(en - ex) });
  };
  // End of Shift tapes, one per POS
  const tapes = {};
  s.columns.forEach(c => {
    const list = rs.filter(r => rType(r) === "EOS_SHIFT_REPORT" && colOf(r, s) === c).sort(preferred);
    tapes[c] = list[0] || null;
    if (list.length > 1) add({ id:`dup|${c}`, group:"info", status:"info", label:`${list.length} EFTPOS Receipts captured for ${c}`, note:`Compared with ${list[0].id}.`, src:list.map(r => r.id) });
  });
  const tapeList = s.columns.map(c => tapes[c]).filter(Boolean);
  const colHasEntries = c => s.payments.some(p => isNum(e.pay[p]?.[c]) && e.pay[p][c] !== 0);
  if (!tapeList.length) add({ id:"notapes", group:"shift", status:"issue", label:"No EFTPOS Receipts captured", note:"Nothing to check the entries against. Capture the EFTPOS Receipts for each POS." });
  s.columns.forEach(c => {
    const t = tapes[c];
    if (!t) { if (tapeList.length && colHasEntries(c)) add({ id:`tape|${c}`, group:"shift", status:"issue", label:`No EFTPOS Receipts for ${c}`, note:`${c} has payment entries but no EFTPOS Receipts were captured, so they could not be checked.` }); return; }
    const k = kfOf(t);
    s.payments.forEach(p => {
      const key = PAY_KEY[p], en = e.pay[p]?.[c];
      if (!key) { if (isNum(en) && en !== 0) add({ id:`pay|${p}|${c}`, group:"info", status:"info", label:`${p} · ${c}: ${fmtMoney(en)}`, note:"No receipt figure to compare with." }); return; }
      let ex = parseNum(k[key]); if (isNum(ex) && p === "Paid Out") ex = Math.abs(ex);
      cmp({ id:`pay|${p}|${c}`, path:`pay|${p}|${c}`, label:`${p} · ${c}`, entered:en, expected:ex, src:[t.id], srcLabel:`${c} receipts` });
    });
  });
  // Sales and litres, added across the tapes (only when no POS with entries is missing its tape)
  const missingCols = s.columns.filter(c => !tapes[c] && colHasEntries(c));
  if (tapeList.length && !missingCols.length) {
    const sumK = key => { const v = tapeList.map(t => parseNum(kfOf(t)[key])).filter(isNum); return v.length ? round2(v.reduce((a,b) => a+b, 0)) : null; };
    const src = tapeList.map(t => t.id), sl = tapeList.length > 1 ? "POS receipts" : "POS receipt";
    [["total","nett_sales","Total sale"],["fuel","fuel_sales","Fuel sale"],["shop","shop_sales","Shop sale"],["litres","fuel_litres_total","Total litres"]].forEach(([f, key, label]) =>
      cmp({ id:`sales|${f}`, path:`sales|${f}`, label, entered:e.sales[f], expected:sumK(key), src, srcLabel:sl, unit: f === "litres" ? "L" : "$" }));
    s.grades.forEach(g => {
      const v = []; tapeList.forEach(t => (kfOf(t).fuel_grades || []).forEach(x => { if (gradeKey(x.grade) === gradeKey(g)) { const n = parseNum(x.litres); if (isNum(n)) v.push(n); } }));
      cmp({ id:`litres|${g}`, path:`litres|${g}`, label:`${g} litres`, entered:e.litres[g], expected: v.length ? round2(v.reduce((a,b) => a+b, 0)) : null, src, srcLabel:sl, unit:"L" });
    });
  }
  // The staff member's own figures must add up
  const { total, fuel, shop } = e.sales;
  if ([total, fuel, shop].every(isNum) && !near(round2(fuel + shop), total))
    add({ id:"fs", path:"sales|shop", group:"entry", status:"diff", label:"Fuel + shop does not equal total sale", entered:round2(fuel + shop), expected:total, diff:round2(fuel + shop - total), enteredLabel:"Fuel + shop", expectedLabel:"Your total sale", note:"Your own figures don't add up." });
  // Paid outs: cash taken from the till must be backed by a receipt
  const poRec = rs.filter(r => rType(r) === "PAID_OUT");
  const poRecTotal = round2(poRec.reduce((a, r) => a + (Math.abs(parseNum(kfOf(r).amount)) || 0), 0));
  const tapePO = tapeList.length ? round2(tapeList.reduce((a, t) => a + Math.abs(parseNum(kfOf(t).paid_out) || 0), 0)) : null;
  const enVals = s.columns.map(c => e.pay["Paid Out"]?.[c]).filter(isNum), enteredPO = enVals.length ? round2(enVals.reduce((a,b) => a+b, 0)) : null;
  const poBase = isNum(tapePO) ? tapePO : enteredPO;
  if (isNum(poBase) && (poBase > 0 || poRec.length)) {
    const gap = round2(poBase - poRecTotal);
    const base = { id:"po", group:"shift", entered:poRecTotal, expected:poBase, diff:round2(poRecTotal - poBase), enteredLabel:"Receipts", expectedLabel: isNum(tapePO) ? "Paid out on POS" : "Paid out entered", src: [...poRec.map(r => r.id), ...(isNum(tapePO) ? tapeList.map(t => t.id) : [])] };
    if (near(gap, 0)) add({ ...base, status:"match", label:"Paid outs backed by receipts" });
    else add({ ...base, status:"issue", label: gap > 0 ? "Paid outs without a receipt" : "Paid-out receipts exceed the POS paid outs",
      note: gap > 0 ? `${fmtMoney(gap)} of cash paid out of the till has no receipt. ${poRec.length} paid-out receipt${poRec.length === 1 ? "" : "s"} captured.` : `Receipts total ${fmtMoney(poRecTotal)}, but the POS shows ${fmtMoney(poBase)} paid out.` });
  }
  const per = tapeList.map(kfOf).filter(k => normDt(k.period_from) && normDt(k.period_to));
  const from = per.length ? per.map(k => normDt(k.period_from)).sort()[0] : e.business_date + "T00:00:00";
  const to = per.length ? per.map(k => normDt(k.period_to)).sort().slice(-1)[0] : e.business_date + "T23:59:59";
  poRec.forEach(r => {
    const k = kfOf(r), dt = normDt(k.receipt_datetime), amt = Math.abs(parseNum(k.amount));
    if (dt && (dt < from || dt > to)) add({ id:`podate|${r.id}`, group:"shift", status:"issue", label:"Paid-out receipt dated outside this shift", note:`${fmtMoney(amt)}${k.description ? ` (${k.description})` : ""} is dated ${fmtDt(dt)}. The shift ran ${fmtDt(from)} to ${fmtDt(to)}.`, src:[r.id] });
    if (!k.description) add({ id:`podesc|${r.id}`, group:"shift", status:"issue", label:"Paid out with no description", note:`Nothing says what the ${fmtMoney(amt)} was for.`, src:[r.id] });
  });
  // Till variance (from the entered figures)
  const t = computeEos(e);
  if (isNum(t.variance)) {
    const tv = tapeList.map(x => { const cv = parseNum(kfOf(x).cash_variance); return isNum(cv) && cv !== 0 ? `${colOf(x, s)} receipt: cash ${cv > 0 ? "over" : "short"} ${fmtMoney(Math.abs(cv))}` : null; }).filter(Boolean);
    const ok = withinTolerance(t.variance, tillTol(e.site));
    add({ id:"variance", group:"shift", status: ok ? "match" : "issue", label: ok ? "Till variance within tolerance" : `Till ${t.variance > 0 ? "over" : "short"} by ${fmtMoney(Math.abs(t.variance))}`,
      entered:t.grand, expected:e.sales.total, diff:t.variance, enteredLabel:"Payments TOTAL", expectedLabel:"Total sale",
      note:`Outside the ±${fmtMoney(tillTol(e.site))} tolerance (proposed).${tv.length ? " " + tv.join(" · ") + "." : ""}`, src:tapeList.map(x => x.id) });
  }
  const entryDiffs = items.filter(i => i.group === "entry" && i.status === "diff");
  const shiftIssues = items.filter(i => i.group === "shift" && i.status === "issue");
  const matches = items.filter(i => i.status === "match");
  return { items, entryDiffs, shiftIssues, matches, info: items.filter(i => i.status === "info"), compared: matches.length + entryDiffs.length };
}

/* ───────────── Level 1: results for the staff member ───────────── */
function flagCard(d, kind, locked, reason) {
  const unit = d.unit || "$";
  const hasCmp = isNum(d.entered) || isNum(d.expected);
  const src = (d.src || []).slice(0, 3);
  return `<div class="flagcard ${kind}">
    <b>${esc(d.label)}</b>
    ${hasCmp ? `<div class="cmp"><div><div class="k">${esc(d.enteredLabel || "Entered")}</div><div class="v">${esc(fmtVal(d.entered, unit))}</div></div><div><div class="k">${esc(d.expectedLabel || d.srcLabel || "Receipt")}</div><div class="v">${esc(fmtVal(d.expected, unit))}</div></div><div><div class="k">Difference</div><div class="v" style="color:${kind === "shift" ? "var(--warn)" : "var(--bad)"}">${esc(fmtDiff(d.diff, unit))}</div></div></div>` : ""}
    ${d.note ? `<div class="small muted">${esc(d.note)}</div>` : ""}
    ${(!locked && d.path) || src.length ? `<div class="btnrow">${!locked && d.path ? `<button class="btn sm" data-act="goField" data-path="${esc(d.path)}">Fix entry</button>` : ""}${src.map(id => `<button class="btn sm ghost" data-act="openRec" data-id="${esc(id)}">${src.length > 1 ? esc(receiptShort(id)) : "View receipt"}</button>`).join("")}</div>` : ""}
    ${locked ? (reason ? `<div class="small"><b>Staff note:</b> ${esc(reason)}</div>` : `<div class="small muted">No note from staff.</div>`)
      : `<textarea class="field text" data-reason="${esc(d.id)}" rows="2" placeholder="${kind === "entry" ? "Keeping this figure? Say why" : "Explain for the business owner"}">${esc(reason || "")}</textarea>`}
  </div>`;
}
function receiptShort(id) { const r = state.receipts.find(x => x.id === id); return r ? `${rType(r) === "EOS_SHIFT_REPORT" ? (r.pos || "EFTPOS Receipts") : rType(r) === "PAID_OUT" ? "Paid-out slip" : rType(r) === "EFTPOS_SETTLEMENT" ? "NAB slip" : "Receipt"}` : id.slice(-5); }
function viewCheck() {
  const e = state.eos, s = site(), locked = e.status !== "DRAFT";
  if (locked) return viewSubmitted(e);
  const c = compareEos(e), open = c.entryDiffs.length + c.shiftIssues.length;
  const v = computeEos(e).variance;
  return `
    <div class="stack" style="gap:4px"><span class="eyebrow">Step 2 · Check against receipts</span><h2 style="font-size:24px">${open ? `${open} item${open > 1 ? "s" : ""} to look at` : "Everything matches"}</h2>
      <p class="small muted" style="margin:0">${c.compared} figures compared with the receipts for ${esc(s.name)}, ${esc(ddmmyy(e.business_date))}.</p></div>
    <div class="tiles">
      <div class="tile"><div class="eyebrow">Match</div><div class="v" style="color:var(--ok)">${c.matches.filter(m => m.group === "entry").length}</div></div>
      <div class="tile"><div class="eyebrow">Entries differ</div><div class="v" style="color:${c.entryDiffs.length ? "var(--bad)" : "inherit"}">${c.entryDiffs.length}</div></div>
      <div class="tile"><div class="eyebrow">Shift discrepancies</div><div class="v" style="color:${c.shiftIssues.length ? "var(--warn)" : "inherit"}">${c.shiftIssues.length}</div></div>
      <div class="tile"><div class="eyebrow">Till variance</div><div class="v">${esc(signed(v))}</div></div>
    </div>
    ${c.entryDiffs.length ? `<div class="stack"><h3>Your entries differ from the receipts</h3><p class="small muted" style="margin:0">Usually a typing error. Check the paperwork, fix the figure and check again. If your figure is right, say why.</p>${c.entryDiffs.map(d => flagCard(d, "entry", false, e.reasons[d.id])).join("")}</div>` : ""}
    ${c.shiftIssues.length ? `<div class="stack"><h3>Shift discrepancies</h3><p class="small muted" style="margin:0">These come from the receipts themselves, so retyping won't clear them. They go to the business owner with your note.</p>${c.shiftIssues.map(d => flagCard(d, "shift", false, e.reasons[d.id])).join("")}</div>` : ""}
    ${!open ? `<div class="banner ok">${ICON.check}<div>Every entry matches the receipts and the till is within tolerance.</div></div>` : ""}
    ${c.info.length ? `<div class="card"><h3>For information</h3><div class="stack">${c.info.map(i => `<div class="ck info"><span class="i">${ICON.dash}</span><div><div>${esc(i.label)}</div><div class="d" style="font-family:var(--f-body)">${esc(i.note || "")}</div></div></div>`).join("")}</div></div>` : ""}
    ${c.matches.length ? `<div class="card"><details><summary class="row between"><b>${c.matches.length} checks passed</b><span class="small" style="color:var(--accent);font-weight:600">Show</span></summary><div class="stack" style="margin-top:8px;gap:4px">${c.matches.map(m => `<div class="row between small"><span>${esc(m.label)}</span><span class="mono">${esc(fmtVal(m.entered, m.unit))}</span></div>`).join("")}</div></details></div>` : ""}
    <div class="stickybar"><button class="btn" data-act="toForm">Back to form</button><button class="btn primary" data-act="submitEos">${open ? "Submit with flags" : "Submit"}</button></div>`;
}
function viewSubmitted(e) {
  const s = SITES[e.site], d = e.discrepancies || [];
  return `
    <div class="stack" style="gap:4px"><span class="eyebrow">Step 2 · Submitted</span><h2 style="font-size:24px">EOS report submitted</h2>
      <p class="small muted" style="margin:0">${esc(s.name)} · ${esc(ddmmyy(e.business_date))} · ${esc(fmtStamp(e.submitted_at, s.tz))}</p></div>
    <div class="card" style="gap:6px"><div class="row between"><span class="mono" style="font-weight:600">${esc(e.id)}</span>${reportPill(e)}</div>
      <div class="small muted">Revision ${e.revision || 1} · till variance ${esc(signed(e.computed?.variance))}</div></div>
    ${d.length ? `<div class="banner warn">${ICON.warn}<div>${d.length} item${d.length > 1 ? "s were" : " was"} flagged to the business owner.</div></div>${d.map(x => flagCard(x, x.group, true, x.reason)).join("")}`
      : e.discrepancies ? `<div class="banner ok">${ICON.check}<div>No flags: the entries matched the receipts.</div></div>` : ""}
    ${(() => { const rv = reviewStatus(e), last = e.review?.history?.slice(-1)[0] || (e.owner_review ? { note: e.owner_review.note, at: e.owner_review.at } : null);
      return rv && rv !== "OPEN" ? `<div class="banner ${rv === "APPROVED" ? "ok" : "info"}">${ICON.info}<div><b>Owner review: ${esc(REVIEW[rv].label)}</b>${last?.at ? ` · ${esc(fmtStamp(last.at, s.tz))}` : ""}${last?.note ? `<div class="small">${esc(last.note)}</div>` : ""}</div></div>` : ""; })()}
    <div class="banner info">${ICON.info}<div><b>This report is final.</b> Submitted reports and this day's receipts can't be changed, so the business owner sees exactly what was submitted. If something is wrong, tell the business owner; they record it in their review.</div></div>
    <div class="stickybar"><button class="btn" data-act="toForm">View entries</button></div>`;
}
function runCheck() {
  const e = state.eos; recalcEos();
  const c = compareEos(e), at = new Date().toISOString(), entry = { at, entry_diffs:c.entryDiffs.length, shift_issues:c.shiftIssues.length };
  eosEvent("check", `${c.entryDiffs.length} entr${c.entryDiffs.length === 1 ? "y differs" : "ies differ"} from the receipts; ${c.shiftIssues.length} shift discrepanc${c.shiftIssues.length === 1 ? "y" : "ies"}`);
  e.checks_run = (e.checks_run || 0) + 1;
  if (!e.first_check) e.first_check = entry;
  e.check_log = [...(e.check_log || []), entry].slice(-20);
  state.eosDirty = true; saveDraftLocal();
  state.eosStage = "check"; render(); $("#view").scrollTop = 0;
}
function goField(path) {
  state.eosStage = "form"; render();
  const inp = [...document.querySelectorAll("#view [data-eos]")].find(i => i.dataset.eos === path);
  if (inp) { inp.scrollIntoView({ block:"center" }); setTimeout(() => { inp.focus(); inp.select?.(); }, 250); }
}
function demoFill() {
  const e = state.eos, s = site();
  s.columns.forEach(c => s.payments.forEach(p => { const v = DEMO_ENTRIES.pay[c]?.[p]; if (v !== undefined) e.pay[p][c] = v; }));
  Object.assign(e.sales, DEMO_ENTRIES.sales);
  s.grades.forEach(g => { if (DEMO_ENTRIES.litres[g] !== undefined) e.litres[g] = DEMO_ENTRIES.litres[g]; });
  eosEvent("demo", "Demo entries typed in");
  state.eosDirty = true; saveDraftLocal(); render();
  toast("Demo entries typed in, including two typing errors");
}
function saveDraftLocal() { try { localStorage.setItem("shiftclose2.draft." + state.eosKey, JSON.stringify(state.eos)); } catch {} }
async function saveEos(status) {
  const e = state.eos, s = site(), now = new Date().toISOString();
  if (state.eosStage === "form") recalcEos(); else { const r = computeEos(e); e.computed = { ...(e.computed || {}), total:r.grand, variance:r.variance }; }
  if (!e.id) { e.id = newId("EOS", s.code, e.business_date); e.created_at = now; e.created_by = svc.uid || null; }
  eosEvent(status === "DRAFT" ? "draft_saved" : "submitted", status === "DRAFT" ? "" : `${(e.discrepancies || []).length} item(s) flagged to the business owner`);
  e.updated_at = now; e.status = status;
  if (status !== "DRAFT") { e.submitted_at = now; e.submitted_by = svc.uid || state.user?.id || null; e.settings_version = SETTINGS.version; e.till_tolerance = tillTol(e.site); } // which rules the check used
  try { await UC.saveEosReport(e); state.eosDirty = false; try { localStorage.removeItem("shiftclose2.draft." + state.eosKey); } catch {}
    toast(status === "DRAFT" ? `Draft saved · ${e.id}` : status === "FLAGGED" ? `Submitted · ${e.discrepancies.length} flagged to the owner` : `Submitted · ${e.id}`); }
  catch (err) {
    if (err?.code === "locked") { toast(err.message); state.eos = null; state.eosDirty = false; try { localStorage.removeItem("shiftclose2.draft." + state.eosKey); } catch {} closeSheet(); render(); return; }
    toast(`Could not save (${err?.code || "error"}). Your entries are kept on this device.`); if (status !== "DRAFT") { e.status = "DRAFT"; e.submitted_at = null; } saveDraftLocal(); }
  closeSheet(); if (status !== "DRAFT") state.eosStage = "check"; render(); if (status !== "DRAFT") $("#view").scrollTop = 0;
}
function openSubmit() {
  const e = state.eos, c = compareEos(e), open = [...c.entryDiffs, ...c.shiftIssues], r = computeEos(e);
  const noNote = open.filter(d => !(e.reasons[d.id] || "").trim()).length;
  openSheet(`<h2>Submit EOS report</h2>
    ${open.length ? `<div class="banner warn">${ICON.warn}<div><b>${open.length} item${open.length > 1 ? "s" : ""} will be flagged to the business owner</b>${c.entryDiffs.length ? `, including ${c.entryDiffs.length} entr${c.entryDiffs.length === 1 ? "y" : "ies"} that still differ from the receipts` : ""}.${noNote ? `<div class="small" style="margin-top:4px">${noNote} ha${noNote === 1 ? "s" : "ve"} no note from you.</div>` : ""}</div></div>`
      : `<div class="banner ok">${ICON.check}<div>No flags. Your entries match the receipts.</div></div>`}
    ${r.blankPay ? `<div class="banner info">${ICON.info}<div><b>${r.blankPay} payment cell${r.blankPay > 1 ? "s are" : " is"} blank.</b> Blank means "not provided", not $0.<div style="margin-top:8px"><button class="btn sm" data-act="zeroBlanks">Enter 0 in the blank cells</button></div></div></div>` : ""}
    <label class="stack small" style="gap:4px"><span class="muted">Operator name</span><input class="field text" id="subOp" value="${esc(e.operator || "")}" placeholder="Required"></label>
    <label class="row small" style="align-items:flex-start"><input type="checkbox" id="subDecl" style="width:20px;height:20px;margin-top:1px;flex:none"><span>I entered these figures for ${esc(site().name)} on ${esc(ddmmyy(e.business_date))} from the shift paperwork.</span></label>
    <div class="btnrow"><button class="btn" data-act="closeSheet">Keep editing</button><button class="btn primary" id="subGo" data-act="doSubmit" disabled>${open.length ? "Submit with flags" : "Submit"}</button></div>`);
  const upd = () => { $("#subGo").disabled = !($("#subDecl").checked && $("#subOp").value.trim()); };
  $("#subDecl").addEventListener("change", upd); $("#subOp").addEventListener("input", upd); upd();
}
function doSubmit() {
  const e = state.eos; e.operator = $("#subOp").value.trim(); e.declaration = true;
  const c = compareEos(e);
  const snap = d => ({ id:d.id, group:d.group, label:d.label, path:d.path || null, entered:d.entered ?? null, expected:d.expected ?? null, diff:d.diff ?? null, unit:d.unit || "$",
    note:d.note || "", src:d.src || [], enteredLabel:d.enteredLabel || null, expectedLabel:d.expectedLabel || d.srcLabel || null, reason:(e.reasons[d.id] || "").trim() });
  e.discrepancies = [...c.entryDiffs, ...c.shiftIssues].map(snap);
  e.compare_summary = { compared:c.compared, matched:c.matches.length, entry_diffs:c.entryDiffs.length, shift_issues:c.shiftIssues.length };
  e.compare_info = c.info.map(i => ({ id:i.id, label:i.label, note:i.note || "" }));
  e.linked_receipts = usableReceipts(e.site, e.business_date).map(r => r.id);
  e.owner_review = null; e.review = null;
  return saveEos(e.discrepancies.length ? "FLAGGED" : "SUBMITTED");
}

