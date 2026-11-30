/* ───────────── Business owner: Reports and analytics ─────────────
   Everything is computed from submitted EOS reports (latest revision per site and day) and the bank matching.
   Charts are inline SVG: one y-axis, thin marks, a legend for two or more series, hover and focus tooltips, and a table view. */
const SERIES = { TRU:"var(--s1)", WWA:"var(--s2)" };
const CHARTS = {};
function anRange() {
  const end = latestDataDate(), a = state.an;
  if (a.range === "custom" && a.from && a.to) return { from:a.from, to:a.to };
  if (a.range === "month") return { from:end.slice(0, 8) + "01", to:end };
  return { from:addDays(end, -(+a.range - 1)), to:end };
}
function anData() {
  const { from, to } = anRange(), sites = state.an.site === "ALL" ? userSites() : [state.an.site];
  const reps = ownerReports().filter(r => sites.includes(r.site) && r.business_date >= from && r.business_date <= to).sort((a, b) => a.business_date.localeCompare(b.business_date));
  const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return { from, to, sites, reps, days };
}
function flagType(x) {
  const l = x.label || "";
  if (/^Till /.test(l)) return "Till outside tolerance";
  if (/without a receipt|exceed the POS/.test(l)) return "Paid outs without a receipt";
  if (/outside this shift/.test(l)) return "Paid-out receipt outside the shift";
  if (/no description/.test(l)) return "Paid out with no description";
  if (/No EFTPOS Receipts/.test(l)) return "Missing EFTPOS Receipts";
  if (x.group === "entry") return "Entry kept that differs from a receipt";
  return "Other";
}
function viewAnalytics() {
  const D = anData(), { reps, days, sites } = D, a = state.an;
  const sum = f => round2(reps.reduce((t, r) => t + (f(r) || 0), 0));
  const total = sum(r => r.sales?.total), fuel = sum(r => r.sales?.fuel), shop = sum(r => r.sales?.shop), litres = sum(r => r.sales?.litres);
  const firstData = ownerReports().map(r => r.business_date).sort()[0] || D.from;
  const expected = days.filter(d => d >= firstData).length * sites.length, flagged = reps.filter(r => (r.discrepancies || []).length).length;
  const outTol = reps.filter(r => isNum(r.computed?.variance) && Math.abs(r.computed.variance) > tillTol(r.site)).length;
  const tols = [...new Set(sites.map(tillTol))], bandTol = Math.max(...tols);
  const netVar = sum(r => r.computed?.variance);
  const bank = sites.map(c => bankRecon(c)).map(m => ({ ...m, rows: m.rows.filter(r => r.date >= D.from && r.date <= D.to) }));
  const bExp = round2(bank.reduce((t, m) => t + m.rows.reduce((u, r) => u + r.amount, 0), 0)), bMat = round2(bank.reduce((t, m) => t + m.rows.filter(r => ["MATCHED","COMBINED","SPLIT"].includes(r.status)).reduce((u, r) => u + r.amount, 0), 0));
  const hasBank = bank.some(m => m.coverage);
  const vw = Math.min(($("#view")?.clientWidth || 380) - 32, 1200), full = Math.max(280, vw - 30), half = vw >= 1000 ? Math.floor((vw - 14) / 2) - 30 : full;
  const filters = `<div class="filters" role="group" aria-label="Filters">
    <label class="lbl">Period<select class="field" data-change="anRange">${[["7","Last 7 days"],["30","Last 30 days"],["90","Last 90 days"],["month","This month"],["custom","Custom range"]].map(([v, l]) => `<option value="${v}" ${a.range === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    ${a.range === "custom" ? `<label class="lbl">From<input type="date" class="field" data-change="anFrom" value="${esc(D.from)}"></label><label class="lbl">To<input type="date" class="field" data-change="anTo" value="${esc(D.to)}"></label>` : ""}
    ${userSites().length > 1 ? `<label class="lbl">Site<select class="field" data-change="anSite"><option value="ALL">All sites</option>${userSites().map(c => `<option value="${c}" ${a.site === c ? "selected" : ""}>${esc(SITES[c].name)}</option>`).join("")}</select></label>` : ""}
    ${can("analytics.export") && reps.length ? `<button class="btn sm" data-act="anExport" style="margin-left:auto">${ICON.download} Export CSV</button>` : ""}</div>`;
  const head = `<div class="pagehead"><span class="crumb">Insights</span><h1 class="page">Reports and analytics</h1><p class="small muted">${esc(longDate(D.from))} to ${esc(longDate(D.to))} · from ${reps.length} submitted EOS report${reps.length === 1 ? "" : "s"}${reps.some(r => r.synthetic) ? " (includes synthetic data)" : ""}.</p></div>`;
  if (!reps.length) return head + filters + `<div class="empty">${ICON.chart}<div><b>No submitted reports in this period</b></div><div class="small">Choose a longer period${can("demo.load") ? `, or <button class="linkbtn" data-act="loadDemo">load the synthetic November history</button>` : ""}.</div></div>`;
  // Payment mix, fuel by grade, flags by type
  const mix = {}; reps.forEach(r => { const s = SITES[r.site]; s.payments.forEach(p => { if (p === "Paid In") return; const v = s.columns.reduce((t, c) => t + (isNum(r.pay?.[p]?.[c]) ? r.pay[p][c] : 0), 0); if (v) mix[p === "Final Drop" ? "Safe Drop" : p] = round2((mix[p === "Final Drop" ? "Safe Drop" : p] || 0) + v); }); });
  const grades = {}; reps.forEach(r => Object.entries(r.litres || {}).forEach(([g, v]) => { if (isNum(v)) grades[g] = round2((grades[g] || 0) + v); }));
  const flags = {}; reps.forEach(r => (r.discrepancies || []).forEach(x => { const k = flagType(x); flags[k] = (flags[k] || 0) + 1; }));
  const series = sites.map(c => ({ key:c, name:SITES[c].name, color:SERIES[c] || "var(--s1)", values: days.map(d => { const r = reps.find(x => x.site === c && x.business_date === d); return r ? r.sales?.total ?? null : null; }) }));
  const vpts = reps.filter(r => isNum(r.computed?.variance)).map(r => ({ x:r.business_date, y:r.computed.variance, site:r.site, id:r.id }));
  return head + filters + `
    <div class="kpis">
      <div class="kpi"><span class="k">Total sales</span><span class="v">${esc(compactMoney(total))}</span><span class="s">Fuel ${esc(compactMoney(fuel))} · shop ${esc(compactMoney(shop))}</span></div>
      <div class="kpi"><span class="k">Fuel sold</span><span class="v">${esc(fmtNum(litres, 0))} L</span><span class="s">${litres ? `Average ${esc(fmtMoney(round2(fuel / litres)))} per litre` : ""}</span></div>
      <div class="kpi"><span class="k">Reports submitted</span><span class="v">${reps.length} of ${expected}</span><span class="s">${Math.round(reps.length / expected * 100)}% of site-days · ${flagged} flagged (${Math.round(flagged / reps.length * 100)}%)</span></div>
      <div class="kpi"><span class="k">Bank settlements matched</span><span class="v">${hasBank && bExp ? Math.round(bMat / bExp * 1000) / 10 + "%" : "—"}</span><span class="s">${hasBank ? `${esc(compactMoney(bMat))} of ${esc(compactMoney(bExp))}` : "No statement loaded"}</span></div>
    </div>
    <div class="card"><div class="row between wrap"><h3>Total sales by day</h3>${series.length > 1 ? legendHtml(series) : ""}</div>${lineChart("sales", days, series, full, 230)}</div>
    <div class="card"><div class="row between wrap"><div><h3>Till variance by day</h3><p class="small muted" style="margin:0">Payments TOTAL minus total sale. Shaded band: ±${esc(fmtMoney(bandTol))} tolerance (proposed${tols.length > 1 ? "; the largest of the site tolerances" : ""}). ${outTol} of ${reps.length} reports outside it; net ${esc(signed(netVar))}.</p></div>${series.length > 1 ? legendHtml(series) : ""}</div>${dotChart("var", days, vpts, full, 200, bandTol)}</div>
    <div class="two">
      <div class="card"><h3>How customers paid</h3><p class="small muted" style="margin:0">Share of payments TOTAL. Safe drop is cash taken to the safe.</p>${hbars(Object.entries(mix).sort((x, y) => y[1] - x[1]), v => fmtMoney(v), true)}</div>
      <div class="card"><h3>Fuel litres by grade</h3>${hbars(Object.entries(grades).sort((x, y) => y[1] - x[1]), v => fmtNum(v, 0) + " L")}</div>
    </div>
    <div class="two">
      <div class="card"><h3>Flags by type</h3><p class="small muted" style="margin:0">Items still open when staff submitted, so they went to you.</p>${Object.keys(flags).length ? hbars(Object.entries(flags).sort((x, y) => y[1] - x[1]), v => String(v)) : `<p class="small" style="margin:0">No flags in this period.</p>`}</div>
      <div class="card"><h3>Bank settlement status</h3>${hasBank ? hbars(Object.entries(bank.reduce((o, m) => { m.rows.forEach(r => { const k = BANK_STATUS[r.explained ? "EXPLAINED" : r.status].label; o[k] = round2((o[k] || 0) + r.amount); }); return o; }, {})).sort((x, y) => y[1] - x[1]), v => compactMoney(v), true) : `<p class="small" style="margin:0">Load a bank statement on the Bank page to see this.</p>`}</div>
    </div>
    <div class="card"><details><summary class="row between"><b>Table view · ${reps.length} reports</b><span class="small" style="color:var(--accent);font-weight:600">Show</span></summary>
      <div class="tbl" style="margin-top:10px"><table><thead><tr><th>Day</th><th>Site</th><th class="n">Total sale</th><th class="n">Fuel</th><th class="n">Shop</th><th class="n">Litres</th><th class="n">Variance</th><th class="n">Flags</th><th>Review</th></tr></thead><tbody>
      ${reps.slice().reverse().map(r => `<tr class="click" data-act="openOwner" data-id="${esc(r.id)}"><td class="m">${esc(ddmmyy(r.business_date))}</td><td>${esc(SITES[r.site].name)}</td><td class="n">${esc(fmtNum(r.sales?.total))}</td><td class="n">${esc(fmtNum(r.sales?.fuel))}</td><td class="n">${esc(fmtNum(r.sales?.shop))}</td><td class="n">${esc(fmtNum(r.sales?.litres))}</td><td class="n">${esc(signed(r.computed?.variance))}</td><td class="n">${(r.discrepancies || []).length}</td><td>${reviewPill(reviewStatus(r)) || '<span class="small muted">—</span>'}</td></tr>`).join("")}
      </tbody></table></div></details></div>
    <p class="small muted" style="margin:0">Figures are what staff submitted on the EOS report. Not shown yet: voids, refunds and margins, which need Idealpos data (to be agreed).</p>`;
}
const legendHtml = series => `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>`;
const niceMax = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
const tickFmt = (v, max) => max >= 10000 ? (v / 1000).toLocaleString("en-AU") + "K" : v.toLocaleString("en-AU");
function lineChart(id, xs, series, W, H) {
  const P = { l:46, r:70, t:10, b:24 }, w = W - P.l - P.r, h = H - P.t - P.b;
  const max = niceMax(Math.max(...series.flatMap(s => s.values.filter(isNum)), 1));
  const x = i => P.l + (xs.length === 1 ? w / 2 : i * w / (xs.length - 1)), y = v => P.t + h - v / max * h;
  const ticks = [0, .25, .5, .75, 1].map(f => f * max);
  const step = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(w / 70))));
  let g = ticks.map(t => `<line class="gl" x1="${P.l}" x2="${P.l + w}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${P.l - 6}" y="${y(t) + 4}" text-anchor="end">${tickFmt(t, max)}</text>`).join("");
  g += xs.map((d, i) => i % step ? "" : `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(d.slice(8))}/${esc(d.slice(5, 7))}</text>`).join("");
  series.forEach(s => {
    let path = "", pen = false; s.values.forEach((v, i) => { if (isNum(v)) { path += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; } else pen = false; });
    g += `<path d="${path}" fill="none" style="stroke:${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const li = s.values.map((v, i) => isNum(v) ? i : -1).filter(i => i >= 0).pop();
    if (li !== undefined) g += `<circle cx="${x(li)}" cy="${y(s.values[li])}" r="4" style="fill:${s.color};stroke:var(--surface)" stroke-width="2"/><text class="val" x="${x(li) + 8}" y="${y(s.values[li]) + 4}">${esc(compactMoney(s.values[li]))}</text>`;
  });
  g += `<line class="xh" x1="0" x2="0" y1="${P.t}" y2="${P.t + h}" style="stroke:var(--ink-3);display:none" stroke-width="1"/><rect class="zone" x="${P.l}" y="${P.t}" width="${w}" height="${h}" fill="transparent" tabindex="0" aria-label="Sales by day: use left and right arrow keys to read each day"/>`;
  CHARTS[id] = { type:"line", xs, series, x, P, w };
  return `<div class="chart" data-chart="${id}"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart of total sales by day${series.length > 1 ? " for " + series.map(s => s.name).join(" and ") : ""}">${g}</svg><div class="tip" role="status"></div></div>`;
}
function dotChart(id, xs, pts, W, H, tol) {
  const P = { l:46, r:14, t:10, b:24 }, w = W - P.l - P.r, h = H - P.t - P.b;
  const m = niceMax(Math.max(tol * 3, ...pts.map(p => Math.abs(p.y)))), x = d => P.l + (xs.length === 1 ? w / 2 : xs.indexOf(d) * w / (xs.length - 1)), y = v => P.t + h / 2 - v / m * (h / 2);
  const step = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(w / 70))));
  let g = `<rect x="${P.l}" y="${y(tol)}" width="${w}" height="${y(-tol) - y(tol)}" style="fill:var(--tol)"/>`;
  g += [-m, -m / 2, 0, m / 2, m].map(t => `<line class="gl" x1="${P.l}" x2="${P.l + w}" y1="${y(t)}" y2="${y(t)}" ${t === 0 ? 'style="stroke:var(--ink-3)"' : ""}/><text class="ax" x="${P.l - 6}" y="${y(t) + 4}" text-anchor="end">${t > 0 ? "+" : t < 0 ? "−" : ""}${Math.abs(t).toLocaleString("en-AU")}</text>`).join("");
  g += xs.map((d, i) => i % step ? "" : `<text class="ax" x="${P.l + (xs.length === 1 ? w / 2 : i * w / (xs.length - 1))}" y="${H - 6}" text-anchor="middle">${esc(d.slice(8))}/${esc(d.slice(5, 7))}</text>`).join("");
  pts.forEach(p => { const tip = `${signed(p.y)}|${SITES[p.site].name} · ${ddmmyy(p.x)}|${Math.abs(p.y) > tillTol(p.site) ? "Outside tolerance" : "Within tolerance"}`;
    g += `<g class="pt" data-tip="${esc(tip)}" data-act="openOwner" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(tip.replace(/\|/g, ", "))}"><circle cx="${x(p.x)}" cy="${y(Math.max(-m, Math.min(m, p.y)))}" r="12" fill="transparent"/><circle cx="${x(p.x)}" cy="${y(Math.max(-m, Math.min(m, p.y)))}" r="4.5" style="fill:${SERIES[p.site]};stroke:var(--surface)" stroke-width="2"/></g>`; });
  CHARTS[id] = { type:"dots" };
  return `<div class="chart" data-chart="${id}"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dot chart of till variance by day">${g}</svg><div class="tip" role="status"></div></div>`;
}
function hbars(entries, fmt, share) {
  if (!entries.length) return `<p class="small" style="margin:0">No data.</p>`;
  const max = Math.max(...entries.map(e => e[1])), tot = entries.reduce((a, e) => a + e[1], 0);
  return `<div class="hbar">${entries.map(([k, v]) => `<span class="small">${esc(k)}</span><span class="tr" title="${esc(`${k}: ${fmt(v)}`)}"><span style="width:${Math.max(1, v / max * 100)}%"></span></span><span class="vv small">${esc(share ? Math.round(v / tot * 1000) / 10 + "%" : fmt(v))}${share ? ` <span class="muted" style="font-weight:400">${esc(fmt(v))}</span>` : ""}</span>`).join("")}</div>`;
}
function setTip(tip, lines, px, py, host) {
  tip.replaceChildren(); lines.forEach((l, i) => { const d = document.createElement("div"); if (i === 0) { const b = document.createElement("b"); b.textContent = l; d.appendChild(b); } else { d.className = "small muted"; d.textContent = l; } tip.appendChild(d); });
  tip.style.display = "block"; const hw = host.clientWidth, tw = tip.offsetWidth;
  tip.style.left = Math.max(0, Math.min(hw - tw, px + 12)) + "px"; tip.style.top = Math.max(0, py - 10) + "px";
}
function wireCharts() {
  document.querySelectorAll("#view .chart").forEach(host => {
    const C = CHARTS[host.dataset.chart], tip = host.querySelector(".tip"), svg = host.querySelector("svg"); if (!C) return;
    if (C.type === "line") {
      const zone = svg.querySelector(".zone"), xh = svg.querySelector(".xh");
      const show = i => { const X = C.x(i); xh.setAttribute("x1", X); xh.setAttribute("x2", X); xh.style.display = "";
        tip.replaceChildren(); const t = document.createElement("div"); t.className = "small muted"; t.textContent = longDate(C.xs[i]); tip.appendChild(t);
        C.series.forEach(s => { const r = document.createElement("div"); r.className = "r"; const n = document.createElement("span"); const k = document.createElement("i"); k.style.background = s.color; n.append(k, document.createTextNode(s.name)); const b = document.createElement("b"); b.textContent = isNum(s.values[i]) ? fmtMoney(s.values[i]) : "No report"; r.append(n, b); tip.appendChild(r); });
        tip.style.display = "block"; tip.style.left = Math.max(0, Math.min(host.clientWidth - tip.offsetWidth, X + 12)) + "px"; tip.style.top = "8px"; C.cur = i; };
      const hide = () => { xh.style.display = "none"; tip.style.display = "none"; };
      zone.addEventListener("pointermove", ev => { const r = svg.getBoundingClientRect(), px = ev.clientX - r.left; const i = C.xs.length === 1 ? 0 : Math.round((px - C.P.l) / C.w * (C.xs.length - 1)); show(Math.max(0, Math.min(C.xs.length - 1, i))); });
      zone.addEventListener("pointerleave", hide); zone.addEventListener("blur", hide);
      zone.addEventListener("focus", () => show(C.cur ?? C.xs.length - 1));
      zone.addEventListener("keydown", ev => { if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); show(Math.max(0, Math.min(C.xs.length - 1, (C.cur ?? C.xs.length - 1) + (ev.key === "ArrowLeft" ? -1 : 1)))); } });
    } else {
      svg.querySelectorAll("[data-tip]").forEach(m => {
        const on = () => { const b = m.getBBox(); setTip(tip, m.dataset.tip.split("|"), b.x + b.width / 2, b.y, host); };
        m.addEventListener("pointerenter", on); m.addEventListener("focus", on);
        m.addEventListener("pointerleave", () => tip.style.display = "none"); m.addEventListener("blur", () => tip.style.display = "none");
      });
    }
  });
}
let anResizeT; window.addEventListener("resize", () => { if (state.route !== "analytics") return; clearTimeout(anResizeT); anResizeT = setTimeout(render, 200); });
CHANGE.anRange = t => { state.an.range = t.value; if (t.value === "custom") { const r = { from:addDays(latestDataDate(), -29), to:latestDataDate() }; state.an.from = state.an.from || r.from; state.an.to = state.an.to || r.to; } render(); };
CHANGE.anFrom = t => { state.an.from = t.value; render(); };
CHANGE.anTo = t => { state.an.to = t.value; render(); };
CHANGE.anSite = t => { state.an.site = t.value; render(); };
ACT.anExport = async () => {
  const D = anData(), cols = ["Business date","Site","Status","Review","Total sale","Fuel sale","Shop sale","Litres","Payments TOTAL","Till variance","Flags","Synthetic","Report ID"];
  const rows = D.reps.map(r => [r.business_date, SITES[r.site].name, r.status, REVIEW[reviewStatus(r)]?.label || "", r.sales?.total, r.sales?.fuel, r.sales?.shop, r.sales?.litres, r.computed?.total, r.computed?.variance, (r.discrepancies || []).length, r.synthetic ? "yes" : "", r.id]);
  const csv = [cols, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  if (await saveFile(`eos_reports_${D.from}_${D.to}${state.an.site === "ALL" ? "" : "_" + state.an.site.toLowerCase()}.csv`, csv)) toast("CSV exported");
};
