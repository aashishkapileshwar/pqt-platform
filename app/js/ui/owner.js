/* ───────────── Business owner: Overview, Reports (list + calendar), report detail ───────────── */
const ownerReports = () => latestReports().filter(r => userSites().includes(r.site));
const synPill = r => r.synthetic ? ' <span class="pill">Synthetic</span>' : "";
function latestDataDate() { const d = ownerReports().map(r => r.business_date).sort(); return d[d.length - 1] || todayIn("Australia/Melbourne"); }

/* ── Overview ── */
function viewOverview() {
  const sites = userSites(), all = ownerReports();
  if (!state.ovDate) state.ovDate = latestDataDate();
  const d = state.ovDate, dayReps = sites.map(c => all.find(r => r.site === c && r.business_date === d) || null);
  const toReview = all.filter(needsReview), bankOpen = bankIssueCount();
  const sales = round2(dayReps.filter(Boolean).reduce((a, r) => a + (r.sales?.total || 0), 0));
  const loading = !state.loaded && Store.mode === "shared";
  return `<div class="pagehead"><span class="crumb">Reconciliation</span><h1 class="page">Overview</h1><p class="small muted">End of Shift results for your sites, with anything that needs your attention.</p></div>
    <div class="filters"><label class="lbl">Business day<span class="row" style="gap:6px"><button class="iconbtn" data-act="ovDay" data-v="-1" aria-label="Previous day">${ICON.left}</button><input type="date" class="field" data-change="ovDate" value="${esc(d)}"><button class="iconbtn" data-act="ovDay" data-v="1" aria-label="Next day">${ICON.right}</button></span></label>
      ${!all.length && can("demo.load") ? `<button class="btn" data-act="loadDemo" style="margin-left:auto">Load synthetic November history</button>` : ""}</div>
    ${loading ? `<div class="banner info">${ICON.clock}<div>Loading records…</div></div>` : ""}
    <div class="kpis">
      <div class="kpi"><span class="k">Reports submitted</span><span class="v">${dayReps.filter(Boolean).length} of ${sites.length}</span><span class="s">${esc(longDate(d))}</span></div>
      <button class="kpi" data-act="go" data-v="reports"><span class="k">Reports to review</span><span class="v" style="color:${toReview.length ? "var(--bad)" : "inherit"}">${toReview.length}</span><span class="s">Flagged, Open or Investigating</span></button>
      <button class="kpi" data-act="go" data-v="bank"><span class="k">Bank items to check</span><span class="v" style="color:${bankOpen ? "var(--bad)" : "inherit"}">${bankOpen}</span><span class="s">Variances, missing and unmatched</span></button>
      <div class="kpi"><span class="k">Total sales</span><span class="v">${dayReps.some(Boolean) ? esc(compactMoney(sales)) : "—"}</span><span class="s">All sites, this day</span></div>
    </div>
    <div class="tbl collapse"><table><caption class="visually-hidden">Sites on ${esc(longDate(d))}</caption><thead><tr><th>Site</th><th>EOS report</th><th class="n">Total sale</th><th class="n">Till variance</th><th>Review</th><th>Bank (Day 2)</th><th>Submitted</th></tr></thead><tbody>
      ${sites.map((c, i) => { const r = dayReps[i], s = SITES[c], b = r ? bankDayStatus(c, d) : null;
        return `<tr ${r ? `class="click" data-act="openOwner" data-id="${esc(r.id)}"` : ""}><td><b>${esc(s.name)} ${esc(s.state)}</b></td><td>${r ? reportPill(r) + synPill(r) : '<span class="pill">Not submitted</span>'}</td><td class="n">${r ? esc(fmtMoney(r.sales?.total)) : "—"}</td><td class="n">${r ? esc(signed(r.computed?.variance)) : "—"}</td><td>${r ? (reviewPill(reviewStatus(r)) || '<span class="small muted">No flags</span>') : ""}</td><td>${b ? `<span class="pill ${b.tone}">${esc(b.label)}</span>` : `<span class="small muted">${r ? "Awaiting statement" : ""}</span>`}</td><td class="small muted">${r ? esc(fmtStamp(r.submitted_at, s.tz)) : ""}</td></tr>`; }).join("")}
    </tbody></table></div>
    <div class="cards-sm">${sites.map((c, i) => { const r = dayReps[i], s = SITES[c], b = r ? bankDayStatus(c, d) : null;
      return `<${r ? `button class="rec" data-act="openOwner" data-id="${esc(r.id)}"` : 'div class="rec"'}><span class="grow stack" style="gap:3px"><b>${esc(s.name)} ${esc(s.state)}</b><span class="small">${r ? `${esc(fmtMoney(r.sales?.total))} · variance ${esc(signed(r.computed?.variance))}` : "Not submitted"}</span>${b ? `<span class="small muted">${esc(b.label)}</span>` : ""}</span>${r ? reportPill(r) : ""}</${r ? "button" : "div"}>`; }).join("")}</div>
    <div class="two">
      <div class="card"><div class="row between"><h3>Reports to review</h3><button class="btn sm ghost" data-act="go" data-v="reports">All reports</button></div>
        ${toReview.length ? `<div class="stack">${toReview.slice(0, 6).map(reportRow).join("")}</div>` : `<p class="small muted" style="margin:0">Nothing to review. Flagged reports appear here when staff submit them.</p>`}</div>
      <div class="card"><div class="row between"><h3>Bank</h3><button class="btn sm ghost" data-act="go" data-v="bank">Open bank</button></div>
        <div class="stack">${sites.map(c => { const m = bankRecon(c); return `<div class="row between small" style="border-top:1px solid var(--line-2);padding-top:8px"><span><b>${esc(SITES[c].name)}</b><span class="muted"> · ${m.coverage ? `statements to ${esc(ddmmyy(m.coverage))}` : "no statement yet"}</span></span><span>${m.openCount ? `<span class="pill bad">${m.openCount} to check</span>` : m.coverage ? '<span class="pill ok">Up to date</span>' : ""}</span></div>`; }).join("")}</div></div>
    </div>`;
}
CHANGE.ovDate = t => { if (t.value) { state.ovDate = t.value; render(); } };
ACT.ovDay = t => { state.ovDate = addDays(state.ovDate || latestDataDate(), +t.dataset.v); render(); };
function reportRow(r) {
  const s = SITES[r.site], n = r.discrepancies?.length || 0;
  return `<button class="rec" data-act="openOwner" data-id="${esc(r.id)}"><span class="th" style="color:${needsReview(r) ? "var(--bad)" : "var(--ok)"}">${needsReview(r) ? ICON.warn : ICON.check}</span>
    <span class="grow stack" style="gap:2px"><b>${esc(s.name)} ${esc(s.state)} · ${esc(shortDay(r.business_date))} ${esc(ddmmyy(r.business_date))}</b>
    <span class="small">${r.discrepancies ? (n ? `${n} flag${n > 1 ? "s" : ""}` : "No flags") : "Not compared (v0.1)"} · variance ${esc(signed(r.computed?.variance))}${r.synthetic ? " · Synthetic" : ""}</span></span>${reportPill(r)}</button>`;
}

/* ── Reports: list or calendar ── */
function viewReports() {
  const sites = userSites(), all = ownerReports().filter(r => state.ownerSite === "ALL" || r.site === state.ownerSite);
  const q = all.filter(needsReview), f = state.ownerFilter, list = f === "review" ? q : all;
  const head = `<div class="pagehead"><span class="crumb">Reconciliation</span><h1 class="page">Reports</h1><p class="small muted">EOS reports submitted by staff. Flagged reports need your review: they differ from the receipts, or the receipts themselves show a problem.</p></div>
    <div class="filters">
      <div class="seg" role="group" aria-label="View"><button data-act="repView" data-v="list" aria-pressed="${state.reportsView === "list"}">${ICON.list} List</button><button data-act="repView" data-v="cal" aria-pressed="${state.reportsView === "cal"}">${ICON.cal} Calendar</button></div>
      ${sites.length > 1 ? `<label class="lbl">Site<select class="field" data-change="ownerSite"><option value="ALL">All sites</option>${sites.map(c => `<option value="${c}" ${state.ownerSite === c ? "selected" : ""}>${esc(SITES[c].name)}</option>`).join("")}</select></label>` : ""}
      ${state.reportsView === "list" ? `<div class="seg" role="group" aria-label="Filter"><button data-act="ownerFilter" data-v="review" aria-pressed="${f === "review"}">To review · ${q.length}</button><button data-act="ownerFilter" data-v="all" aria-pressed="${f === "all"}">All · ${all.length}</button></div>` : ""}
    </div>`;
  if (state.reportsView === "cal") return head + viewCalendar(all);
  if (!list.length) return head + `<div class="empty">${ICON.check}<div><b>${f === "review" ? "No reports to review" : "No reports submitted yet"}</b></div><div class="small">${f === "review" ? "Flagged reports appear here when staff submit them." : "Staff submit EOS reports from the End of Shift screens."}${can("demo.load") && !all.length ? ` <button class="linkbtn" data-act="loadDemo">Load the synthetic November history</button>.` : ""}</div></div>`;
  return head + `<div class="tbl collapse"><table><caption class="visually-hidden">EOS reports</caption><thead><tr><th>Business day</th><th>Site</th><th>Status</th><th class="n">Total sale</th><th class="n">Till variance</th><th class="n">Flags</th><th>Bank</th><th>Operator</th></tr></thead><tbody>
    ${list.slice(0, 200).map(r => { const s = SITES[r.site], b = bankDayStatus(r.site, r.business_date); return `<tr class="click" data-act="openOwner" data-id="${esc(r.id)}"><td><b>${esc(shortDay(r.business_date))} ${esc(ddmmyy(r.business_date))}</b></td><td>${esc(s.name)}</td><td>${reportPill(r)}${synPill(r)}</td><td class="n">${esc(fmtMoney(r.sales?.total))}</td><td class="n">${esc(signed(r.computed?.variance))}</td><td class="n">${r.discrepancies?.length ?? "—"}</td><td>${b ? `<span class="pill ${b.tone}">${esc(b.label)}</span>` : '<span class="small muted">Awaiting</span>'}</td><td class="small">${esc(r.operator || "")}</td></tr>`; }).join("")}
    </tbody></table></div><div class="cards-sm">${list.slice(0, 100).map(reportRow).join("")}</div>`;
}
function viewCalendar(all) {
  const m = state.calMonth || latestDataDate().slice(0, 7); state.calMonth = m;
  const [y, mo] = m.split("-").map(Number), first = `${m}-01`, days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const lead = (new Date(first + "T12:00:00Z").getUTCDay() + 6) % 7, today = todayIn("Australia/Melbourne");
  const sites = state.ownerSite === "ALL" ? userSites() : [state.ownerSite];
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(`<div class="day out" aria-hidden="true"></div>`);
  for (let dd = 1; dd <= days; dd++) {
    const d = `${m}-${String(dd).padStart(2, "0")}`;
    const chips = sites.map(c => { const r = all.find(x => x.site === c && x.business_date === d), nm = SITES[c].name;
      if (!r) return d < today ? `<span class="chip none"><span class="t">${esc(nm)}:</span> none</span>` : "";
      const tone = needsReview(r) ? "bad" : r.status === "FLAGGED" && reviewStatus(r) !== "APPROVED" ? "accent" : "ok";
      const b = bankDayStatus(c, d);
      return `<button class="chip ${tone}" data-act="openOwner" data-id="${esc(r.id)}" aria-label="${esc(`${nm} ${ddmmyy(d)}: ${REVIEW[reviewStatus(r)]?.label || "no flags"}`)}">${tone === "bad" ? ICON.warn : ICON.check}<span class="t">${esc(nm)}</span></button>${b && b.tone !== "ok" ? `<span class="chip ${b.tone === "bad" ? "bad" : "none"}"><span class="t">${esc(b.label)}</span></span>` : ""}`; }).join("");
    cells.push(`<div class="day ${d === today ? "today" : ""}"><span class="dn">${dd}</span>${chips}</div>`);
  }
  const label = new Date(first + "T12:00:00").toLocaleDateString("en-AU", { month:"long", year:"numeric" });
  return `<div class="card"><div class="row between"><button class="iconbtn" data-act="calMove" data-v="-1" aria-label="Previous month">${ICON.left}</button><h3>${esc(label)}</h3><button class="iconbtn" data-act="calMove" data-v="1" aria-label="Next month">${ICON.right}</button></div>
    <div class="cal">${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(x => `<span class="dow">${x}</span>`).join("")}${cells.join("")}</div>
    <div class="legend"><span><i style="background:var(--bad-soft);outline:1px solid var(--bad)"></i>To review</span><span><i style="background:var(--accent-soft);outline:1px solid var(--accent)"></i>Being reviewed</span><span><i style="background:var(--ok-soft);outline:1px solid var(--ok)"></i>No flags or approved</span><span><i style="background:var(--surface-2);outline:1px solid var(--line)"></i>Not submitted</span></div></div>`;
}
CHANGE.ownerSite = t => { state.ownerSite = t.value; render(); };
ACT.repView = t => { state.reportsView = t.dataset.v; render(); };
ACT.calMove = t => { const [y, m] = state.calMonth.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + +t.dataset.v, 1)); state.calMonth = d.toISOString().slice(0, 7); render(); };
ACT.ownerFilter = t => { state.ownerFilter = t.dataset.v; render(); };
ACT.openOwner = t => { if (!t.dataset.id || t.dataset.id === "undefined") return; state.route = "reports"; state.ownerId = t.dataset.id; state.ownerTab = "shift"; closeSheet(); render(); scrollTop(); };
ACT.ownerBack = () => { state.ownerId = null; render(); };
ACT.ownerTab = t => { state.ownerTab = t.dataset.v; render(); };

/* ── Report detail ── */
function viewOwnerReport() {
  const r = state.reports.find(x => x.id === state.ownerId);
  if (!r || !userSites().includes(r.site)) { state.ownerId = null; return viewReports(); }
  const s = SITES[r.site], d = r.discrepancies || [], entry = d.filter(x => x.group === "entry"), shift = d.filter(x => x.group === "shift");
  const fc = r.first_check, fixed = fc ? Math.max(0, fc.entry_diffs - entry.length) : null;
  const e = upgradeEos(JSON.parse(JSON.stringify(r)));
  const payRows = s.payments.filter(p => s.columns.some(c => isNum(e.pay[p]?.[c])));
  const bankRows = bankRecon(r.site).rows.filter(x => x.date === r.business_date), bOpen = bankRows.filter(x => x.open).length;
  const rv = reviewStatus(r), tab = state.ownerTab, sum = auditSummary(r.audit || []);
  const tabs = [["shift", `Shift check (Day 1)`, d.length ? `<span class="badge" style="background:${needsReview(r) ? "var(--bad)" : "var(--ink-3)"}">${d.length}</span>` : ""],
    ["bank", "Bank settlement (Day 2)", bOpen ? `<span class="badge">${bOpen}</span>` : ""], ["entries", "Staff entries", ""],
    ["history", "History", sum.edits ? `<span class="badge" style="background:var(--ink-3)">${sum.edits}</span>` : ""]];
  let body = "";
  if (tab === "shift") body = `
    ${fc ? `<div class="banner info">${ICON.info}<div>At the first check, <b>${fc.entry_diffs}</b> entr${fc.entry_diffs === 1 ? "y" : "ies"} differed from the receipts${fixed ? `; staff corrected <b>${fixed}</b> before submitting` : ""}. Checks run: ${r.checks_run || 1}.</div></div>` : ""}
    ${sum.edits ? `<div class="banner ${sum.afterCheck ? "warn" : "info"}">${ICON.history}<div>Staff changed <b>${sum.edits}</b> figure${sum.edits === 1 ? "" : "s"} they had already entered${sum.afterCheck ? `, <b>${sum.afterCheck}</b> of them after seeing the check against the receipts` : ""}. <button class="linkbtn" data-act="ownerTab" data-v="history">See the history</button></div></div>` : ""}
    ${entry.length ? `<div class="stack"><h3>Entries that still differ from the receipts</h3>${entry.map(x => flagCard(x, "entry", true, x.reason)).join("")}</div>` : ""}
    ${shift.length ? `<div class="stack"><h3>Shift discrepancies</h3>${shift.map(x => flagCard(x, "shift", true, x.reason)).join("")}</div>` : ""}
    ${!d.length && r.discrepancies ? `<div class="banner ok">${ICON.check}<div>No flags. Staff entries matched the receipts and the till was within tolerance.</div></div>` : ""}
    ${(r.compare_info || []).length ? `<div class="card"><h3>For information</h3><div class="stack">${r.compare_info.map(i => `<div class="ck info"><span class="i">${ICON.dash}</span><div><div>${esc(i.label)}</div><div class="d" style="font-family:var(--f-body)">${esc(i.note)}</div></div></div>`).join("")}</div></div>` : ""}
    ${(r.linked_receipts || []).length ? `<div class="card"><h3>Receipts</h3><div class="btnrow">${r.linked_receipts.map(id => `<button class="btn sm" style="flex:none" data-act="openRec" data-id="${esc(id)}">${esc(receiptShort(id))}</button>`).join("")}</div></div>` : r.synthetic ? `<p class="small muted" style="margin:0">Synthetic report: there are no receipt photos.</p>` : ""}`;
  else if (tab === "bank") body = `${bankRows.length ? bankRowsHtml(bankRows, { noDate:true }) : `<div class="empty">${ICON.bank}<div><b>No card or cash settlements expected</b></div></div>`}
    <p class="small muted" style="margin:0">Expected amounts are the EOS figures staff submitted. ${esc(BANK_NOT_MATCHED)} <button class="linkbtn" data-act="go" data-v="bank">Upload a statement on the Bank page</button>.</p>`;
  else if (tab === "history") body = historyHtml(r);
  else body = `<div class="card"><div class="minitable"><table><thead><tr><th>Payment</th>${s.columns.map(c => `<th>${esc(c)}</th>`).join("")}<th>Total</th></tr></thead><tbody>
      ${payRows.map(p => `<tr><td>${esc(p)}</td>${s.columns.map(c => `<td class="mono" style="text-align:right">${esc(isNum(e.pay[p][c]) ? fmtNum(e.pay[p][c]) : "—")}</td>`).join("")}<td class="mono" style="text-align:right;font-weight:600">${esc(fmtNum(round2(s.columns.reduce((a, c) => a + (e.pay[p][c] || 0), 0))))}</td></tr>`).join("")}
      </tbody></table></div>
      <dl class="meta"><dt>Fuel sale</dt><dd>${esc(fmtMoney(e.sales.fuel))}</dd><dt>Shop sale</dt><dd>${esc(fmtMoney(e.sales.shop))}</dd><dt>Litres</dt><dd>${esc(fmtVal(e.sales.litres, "L"))}</dd>${s.grades.map(g => `<dt>${esc(g)}</dt><dd>${esc(fmtVal(e.litres[g], "L"))}</dd>`).join("")}${r.notes ? `<dt>Notes</dt><dd style="font-family:var(--f-body)">${esc(r.notes)}</dd>` : ""}</dl></div>`;
  return `<div class="crumb"><button data-act="ownerBack">Reports</button> › ${esc(s.name)} ${esc(ddmmyy(r.business_date))}</div>
    <div class="row between wrap" style="align-items:flex-end"><div class="pagehead"><h1 class="page">${esc(s.name)} ${esc(s.state)} · ${esc(dayName(r.business_date))} ${esc(ddmmyy(r.business_date))}</h1>
      <p class="small muted">EOS report <span class="mono">${esc(r.id)}</span> · rev ${r.revision || 1} · submitted ${esc(fmtStamp(r.submitted_at, s.tz))}${r.operator ? ` by ${esc(r.operator)}` : ""}${synPill(r)}</p></div>
      <div class="row" style="gap:6px"><button class="iconbtn" data-act="ownerStep" data-v="-1" aria-label="Previous day">${ICON.left}</button><button class="iconbtn" data-act="ownerStep" data-v="1" aria-label="Next day">${ICON.right}</button></div></div>
    <div class="kpis">
      <div class="kpi"><span class="k">Total sale</span><span class="v">${esc(fmtMoney(r.sales?.total))}</span></div>
      <div class="kpi"><span class="k">Payments TOTAL</span><span class="v">${esc(fmtMoney(r.computed?.total))}</span></div>
      <div class="kpi"><span class="k">Till variance</span><span class="v" style="color:${isNum(r.computed?.variance) && Math.abs(r.computed.variance) > tillTol(r.site) ? "var(--warn)" : "inherit"}">${esc(signed(r.computed?.variance))}</span><span class="s">Tolerance ±${esc(fmtMoney(tillTol(r.site)))} (proposed)</span></div>
      <div class="kpi"><span class="k">Flags</span><span class="v" style="color:${d.length ? "var(--bad)" : "var(--ok)"}">${d.length}</span><span class="s">${bankRows.length ? `Bank: ${bOpen ? `${bOpen} to check` : bankRows.some(x => x.status === "PENDING") ? "pending" : "matched"}` : ""}</span></div>
    </div>
    ${reviewCard(r, rv)}
    <div class="tabsrow" role="tablist">${tabs.map(([k, l, b]) => `<button role="tab" aria-selected="${tab === k}" data-act="ownerTab" data-v="${k}">${esc(l)}${b}</button>`).join("")}</div>
    ${body}`;
}
function reviewCard(r, rv) {
  const s = SITES[r.site], hist = r.review?.history || [];
  if (!rv) return `<div class="card"><div class="row between wrap"><div><h3>Owner review</h3><p class="small muted" style="margin:0">No flags, so no review is needed. You can still approve it.</p></div><button class="btn" data-act="reviewSet" data-id="${esc(r.id)}">Approve</button></div></div>`;
  return `<div class="card"><div class="row between wrap"><div class="row" style="gap:10px"><h3>Owner review</h3>${reviewPill(rv)}</div><button class="btn ${needsReview(r) ? "primary" : ""}" data-act="reviewSet" data-id="${esc(r.id)}">Update status</button></div>
    ${hist.length ? `<div class="timeline">${hist.slice().reverse().slice(0, 6).map(h => `<div class="ev"><span class="d"></span><div><b>${esc(REVIEW[h.to]?.label || h.to)}</b> · ${esc(h.by_name || "Owner")} · ${esc(fmtStamp(h.at, s.tz))}<div class="muted">${esc(h.note)}</div></div></div>`).join("")}</div>`
      : r.owner_review ? `<p class="small" style="margin:0">Reviewed ${esc(fmtStamp(r.owner_review.at, s.tz))}${r.owner_review.note ? `: ${esc(r.owner_review.note)}` : ""}</p>` : `<p class="small muted" style="margin:0">Opened automatically because the report was submitted with flags.</p>`}
    <p class="small muted" style="margin:0">This app only informs. Follow-up with staff, the bank or the POS happens outside the app.</p></div>`;
}
ACT.ownerStep = t => {
  const r = state.reports.find(x => x.id === state.ownerId); if (!r) return;
  const list = ownerReports().filter(x => x.site === r.site).sort((a, b) => a.business_date.localeCompare(b.business_date));
  const i = list.findIndex(x => x.business_date === r.business_date), nx = list[i + +t.dataset.v];
  if (nx) { state.ownerId = nx.id; render(); } else toast(+t.dataset.v > 0 ? "No later report for this site" : "No earlier report for this site");
};
ACT.reviewSet = t => {
  const r = state.reports.find(x => x.id === t.dataset.id); if (!r) return;
  const cur = reviewStatus(r), opts = allowedNext(r);
  openSheet(`<h2>Update review status</h2><p class="small muted" style="margin:0">${esc(SITES[r.site].name)} · ${esc(ddmmyy(r.business_date))} · now <b>${esc(cur ? REVIEW[cur].label : "No flags")}</b></p>
    <fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="small muted" style="margin-bottom:6px">New status</legend>
      ${opts.map((k, i) => `<label class="row sample" style="cursor:pointer"><input type="radio" name="rvTo" value="${k}" ${i === 0 ? "checked" : ""} style="width:20px;height:20px;flex:none"><span class="grow"><b>${k === "OPEN" && cur && cur !== "OPEN" ? "Reopen" : esc(REVIEW[k].label)}</b><span class="small muted" style="display:block">${{ OPEN:"Needs looking at again.", INVESTIGATING:"You are checking with staff or the paperwork.", RESOLVED:"The cause is known and any fix is done.", APPROVED:"Accepted. Nothing more to do." }[k]}</span></span></label>`).join("")}</fieldset>
    <label class="lbl small">Note (required)<textarea class="field text" id="rvNote" rows="3" placeholder="What you found or decided"></textarea></label>
    <div class="btnrow"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="reviewGo" data-id="${esc(r.id)}">Save</button></div>`);
};
ACT.reviewGo = async t => {
  const note = ($("#rvNote").value || "").trim(), to = document.querySelector('input[name="rvTo"]:checked')?.value;
  if (!note) { $("#rvNote").setAttribute("aria-invalid", "true"); toast("Add a note to change the status"); return; }
  try { await UC.setReview(t.dataset.id, to, note); closeSheet(); toast(`Status: ${REVIEW[to].label}`); render(); }
  catch (e) { toast(e instanceof ReviewError || e instanceof UseCaseError ? e.message : `Could not save (${e?.code || "error"})`); }
};

/* ── History: every change staff made to the report and its receipts (rules in core/audit.js) ── */
const AUDIT_ACTION = { edit:"Changed a figure", demo:"Typed demo entries", zero_blanks:"Filled blank cells", check:"Checked against the receipts", draft_saved:"Saved a draft",
  submitted:"Submitted", captured:"Captured a receipt", read:"Receipt read", correct:"Corrected a receipt figure", confirmed:"Confirmed the receipt figures" };
const auditVal = v => v === null || v === undefined || v === "" ? "blank" : typeof v === "number" ? fmtNum(v) : String(v);
function auditRows(list, tz, src) {
  return list.map(a => `<div class="ev"><span class="d"${a.field ? ' style="background:var(--warn)"' : ""}></span><div class="grow">
      <b>${esc(AUDIT_ACTION[a.action] || a.action)}</b>${src ? ` <span class="small muted">· ${esc(src)}</span>` : ""}${a.phase === "after_check" ? ' <span class="pill warn">After the check</span>' : ""}
      <div class="small muted">${esc(a.by_name || (a.by ? "Staff" : "System"))} · ${esc(fmtStamp(a.at, tz))}</div>
      ${a.field ? `<div class="small"><b>${esc(a.label || a.field)}</b>: <span class="mono">${esc(auditVal(a.from))}</span> → <span class="mono">${esc(auditVal(a.to))}</span></div>` : a.detail ? `<div class="small">${esc(a.detail)}</div>` : ""}</div></div>`).join("");
}
function historyHtml(r) {
  const s = SITES[r.site], recs = (r.linked_receipts || []).map(id => state.receipts.find(x => x.id === id)).filter(Boolean);
  const own = (r.audit || []).slice().sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  const recEvents = recs.flatMap(x => (x.audit || []).map(a => ({ ...a, _src:`${typeLabel(rType(x))}${x.pos ? " " + x.pos : ""}` })))
    .concat(recs.filter(x => !(x.audit || []).length && (x.corrections || []).length).flatMap(x => x.corrections.map(c => ({ action:"correct", field:c.field, label:KF_LABEL[c.field] || c.field, from:c.from, to:c.to, at:c.at, by:c.by, _src:typeLabel(rType(x)) }))))
    .sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  const sum = auditSummary(own);
  return `<div class="card"><h3>EOS report</h3>
      <p class="small muted" style="margin:0">${sum.edits ? `${sum.edits} change${sum.edits === 1 ? "" : "s"} to figures already entered (${sum.afterCheck} after a check), ${sum.checks} check${sum.checks === 1 ? "" : "s"} run.` : own.length ? "No figures were changed after they were first entered." : r.synthetic ? "Synthetic reports have no history." : "No history recorded (submitted before v0.8)."} Typing a figure into a blank cell for the first time isn't listed. Submitted reports can't be changed.</p>
      ${own.length ? `<div class="timeline">${auditRows(own, s.tz)}</div>` : ""}</div>
    <div class="card"><h3>Receipts</h3>
      <p class="small muted" style="margin:0">Captures, AI readings, and every figure staff changed from what the AI read before confirming. Receipts can't be changed once confirmed or once the day is submitted.</p>
      ${recEvents.length ? `<div class="timeline">${recEvents.map(a => auditRows([a], s.tz, a._src)).join("")}</div>` : `<p class="small" style="margin:0">${recs.length ? "No changes recorded." : "No receipts linked to this report."}</p>`}</div>`;
}
