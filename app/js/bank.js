/* ───────────── Bank reconciliation (Day 2): read a CSV bank statement, match settlements to submitted EOS reports ─────────────
   Read only. Nothing is sent to the bank. Rules, not AI: every match can be traced to a line in the statement. */

/* ── CSV reading ── */
function parseCsv(text) {
  text = String(text || "").replace(/^﻿/, "");
  const first = text.split(/\r?\n/).find(l => l.trim()) || "";
  const delim = [",", ";", "\t", "|"].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c !== ""));
}
const MON = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, sept:9, oct:10, nov:11, dec:12 };
function parseDateAU(s, order = "dmy") {
  const t = String(s || "").trim(); if (!t) return null;
  let m, y, mo, d;
  const yy = n => n < 100 ? 2000 + n : n;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/))) { const a = +m[1], b = +m[2]; y = yy(+m[3]); if (order === "mdy") { mo = a; d = b; } else { d = a; mo = b; } }
  else if ((m = t.match(/^(\d{1,2})[\s\-]([A-Za-z]{3,4})[A-Za-z]*[\s\-,]+(\d{2,4})\b/))) { d = +m[1]; mo = MON[m[2].toLowerCase()]; y = yy(+m[3]); }
  else if ((m = t.match(/^[A-Za-z]{3},?\s+(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})/))) { d = +m[1]; mo = MON[m[2].toLowerCase()]; y = +m[3]; }
  else return null;
  if (!mo || mo > 12 || !d || d > 31 || y < 2000 || y > 2100) return null;
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return new Date(iso + "T12:00:00Z").getUTCDate() === d ? iso : null;
}
function parseAmount(s) {
  let t = String(s ?? "").trim(); if (!t) return null;
  let sign = 1;
  if (/\bCR\b/i.test(t)) t = t.replace(/\bCR\b/i, ""); else if (/\bDR\b/i.test(t)) { sign = -1; t = t.replace(/\bDR\b/i, ""); }
  if (/^\(.*\)$/.test(t)) { sign = -1; t = t.slice(1, -1); }
  t = t.replace(/\bAUD\b/i, "").replace(/[$\s,]/g, "");
  if (/[A-Za-z]/.test(t)) return null; // text, not an amount
  if (/^[-−]/.test(t)) { sign *= -1; t = t.slice(1); }
  if (/^\+/.test(t)) t = t.slice(1);
  if (!/^\d*\.?\d+$/.test(t)) return null;
  return round2(sign * parseFloat(t));
}
const HDR = {
  date: /^(transaction |trans\.? |posting |posted |value |effective )?date$|^date posted$|^posted$/i,
  desc: /desc|narrative|details|particulars|memo|transaction$|^reference$|^payee/i,
  debit: /debit|withdrawal|money out|paid out|^dr$/i,
  credit: /credit|deposit|money in|paid in|^cr$/i,
  amount: /^amount|^value$|^amt|^transaction amount/i,
  balance: /balance/i
};
function detectColumns(rows) {
  const n = Math.max(...rows.slice(0, 20).map(r => r.length));
  const map = { date:null, desc:null, amount:null, debit:null, credit:null, balance:null };
  let start = 0, header = null;
  // A header row: no cell is a date, and at least two cells look like column names
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const r = rows[i], hits = Object.keys(HDR).filter(k => r.some(c => HDR[k].test(c)));
    if (hits.length >= 2 && !r.some(c => parseDateAU(c))) { header = r; start = i + 1; break; }
  }
  if (header) {
    header.forEach((c, i) => { for (const k of ["balance","debit","credit","amount","date","desc"]) if (map[k] === null && HDR[k].test(c)) { map[k] = i; break; } });
    if (map.desc === null) { const used = new Set(Object.values(map).filter(v => v !== null)); map.desc = header.findIndex((c, i) => !used.has(i) && c); if (map.desc < 0) map.desc = null; }
  }
  // Fill any gaps from the data itself (also covers exports with no header row, e.g. NAB and CommBank CSVs)
  const body = rows.slice(start, start + 40);
  const share = (i, f) => { const v = body.map(r => r[i]).filter(c => c !== undefined && c !== ""); return v.length ? v.filter(f).length / v.length : 0; };
  const cols = [...Array(n).keys()];
  if (map.date === null) map.date = cols.find(i => share(i, c => parseDateAU(c)) >= 0.8) ?? null;
  const numeric = cols.filter(i => i !== map.date && share(i, c => parseAmount(c) !== null) >= 0.8 && !Object.values(map).includes(i));
  if (map.amount === null && map.debit === null && map.credit === null) {
    // signed amount = a numeric column with negatives; balance = the other (usually last) numeric column
    const signedCol = numeric.find(i => body.some(r => (parseAmount(r[i]) ?? 0) < 0)) ?? numeric[0];
    if (signedCol !== undefined) map.amount = signedCol;
    if (map.balance === null) { const rest = numeric.filter(i => i !== signedCol); if (rest.length) map.balance = rest[rest.length - 1]; }
  }
  if (map.desc === null) {
    const used = new Set(Object.values(map).filter(v => v !== null));
    const txt = cols.filter(i => !used.has(i)).map(i => [i, body.reduce((a, r) => a + (parseAmount(r[i]) === null && !parseDateAU(r[i]) ? String(r[i] || "").length : 0), 0)]).sort((a, b) => b[1] - a[1]);
    if (txt.length && txt[0][1] > 0) map.desc = txt[0][0];
  }
  // Date order: AU (day first) unless the data proves otherwise
  let order = "dmy";
  if (map.date !== null) {
    const parts = body.map(r => String(r[map.date] || "").match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-]/)).filter(Boolean);
    if (parts.some(p => +p[2] > 12) && !parts.some(p => +p[1] > 12)) order = "mdy";
  }
  return { start, header, map, order, ncols: n };
}
function readStatement(rows, det) {
  const { map, order, start } = det, lines = [], errors = [];
  rows.slice(start).forEach((r, i) => {
    const rowNo = start + i + 1;
    const date = parseDateAU(r[map.date], order);
    let amount = null;
    if (map.amount !== null && map.amount !== undefined) amount = parseAmount(r[map.amount]);
    else { const dr = map.debit !== null ? parseAmount(r[map.debit]) : null, cr = map.credit !== null ? parseAmount(r[map.credit]) : null;
      amount = isNum(cr) && cr !== 0 ? Math.abs(cr) : isNum(dr) && dr !== 0 ? -Math.abs(dr) : (isNum(cr) || isNum(dr) ? 0 : null); }
    const desc = (map.desc !== null ? r[map.desc] : "") || "";
    if (!date && /opening|closing|total|balance b\/f|balance c\/f/i.test(r.join(" "))) return; // summary rows
    if (!date) { errors.push({ row: rowNo, reason: `No date in "${(r[map.date] ?? "").slice(0, 20)}"` }); return; }
    if (!isNum(amount)) { errors.push({ row: rowNo, reason: "No amount" }); return; }
    const balance = map.balance !== null && map.balance !== undefined ? parseAmount(r[map.balance]) : null;
    lines.push({ date, desc: desc.replace(/\s+/g, " ").trim(), amount, balance, tender: amount > 0 ? classifyCredit(desc) : null, row: rowNo });
  });
  const ds = lines.map(l => l.date).sort();
  return { lines, errors, from: ds[0] || null, to: ds[ds.length - 1] || null };
}
const TENDER_ORDER = ["manual","amex","motorpass","fleet","mobil","cash","eftpos"];
function classifyCredit(desc) {
  for (const k of TENDER_ORDER) { const t = TENDERS.find(x => x.k === k); if (t.match.test(desc) && !(t.not && t.not.test(desc))) return k; }
  return null;
}
const tenderLabel = k => TENDERS.find(t => t.k === k)?.label || "Other credit";
// Same date, description, amount and running balance = the same bank line. Without a balance, the nth identical line in a file counts as different.
const lineKey = (siteCode, l, occ) => `${siteCode}|${l.date}|${l.desc.toUpperCase()}|${l.amount.toFixed(2)}|${isNum(l.balance) ? l.balance.toFixed(2) : "#" + occ}`;

/* ── Matching ── */
let reconMemo = { key:null, val:null };
function bankLinesFor(siteCode) {
  const out = []; const seen = new Set();
  state.statements.filter(s => s.site === siteCode).forEach(s => (s.lines || []).forEach(l => { if (!seen.has(l.k)) { seen.add(l.k); out.push({ ...l, statement: s.id }); } }));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function expectedFor(siteCode) {
  const out = [];
  latestReports().filter(r => r.site === siteCode).forEach(r => {
    const s = SITES[r.site]; if (!s) return;
    TENDERS.forEach(t => {
      let amt = 0, any = false;
      t.pays.forEach(p => s.columns.forEach(c => { const v = r.pay?.[p]?.[c]; if (isNum(v)) { amt += v; any = true; } }));
      amt = round2(amt);
      if (any && amt > 0) out.push({ key:`${siteCode}|${r.business_date}|${t.k}`, site:siteCode, date:r.business_date, tender:t.k, amount:amt, reportId:r.id, synthetic:!!r.synthetic,
        from:addDays(r.business_date, t.lag[0]), to:addDays(r.business_date, t.lag[1]) });
    });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date) || TENDERS.findIndex(t => t.k === a.tender) - TENDERS.findIndex(t => t.k === b.tender));
}
function bankRecon(siteCode) {
  const memoKey = `${siteCode}|${dataVer}`;
  if (reconMemo[memoKey]) return reconMemo[memoKey];
  const lines = bankLinesFor(siteCode), exp = expectedFor(siteCode);
  const credits = lines.filter(l => l.amount > 0), debits = lines.filter(l => l.amount < 0);
  const coverage = lines.length ? lines[lines.length - 1].date : null;
  const firstLine = lines.length ? lines[0].date : null;
  const used = new Set(), res = new Map(); // expected key -> result
  const inWin = (e, c, extra = 0) => c.date >= e.from && c.date <= addDays(e.to, extra);
  const near = (a, b) => Math.abs(a - b) <= 0.005;
  TENDERS.forEach(t => {
    const E = exp.filter(e => e.tender === t.k), C = credits.filter(c => c.tender === t.k);
    const open = () => E.filter(e => !res.has(e.key));
    // 1. one credit for one day, exact
    E.forEach(e => { const c = C.find(c => !used.has(c.k) && inWin(e, c) && near(c.amount, e.amount)); if (c) { used.add(c.k); res.set(e.key, { status:"MATCHED", credits:[c], diff:0 }); } });
    // 2. one credit for several consecutive days (e.g. a weekend settled on Monday)
    C.filter(c => !used.has(c.k)).forEach(c => {
      const O = open().filter(e => e.from <= c.date && addDays(e.to, 3) >= c.date);
      for (let i = 0; i < O.length && !used.has(c.k); i++) for (let len = 2; len <= 4 && i + len <= O.length; len++) {
        const run = O.slice(i, i + len);
        if (daysBetween(run[0].date, run[run.length - 1].date) > len + 1) break;
        const sum = round2(run.reduce((a, e) => a + e.amount, 0));
        if (near(sum, c.amount)) { used.add(c.k); run.forEach(e => res.set(e.key, { status:"COMBINED", credits:[c], diff:0, group:run.map(x => x.date) })); break; }
      }
    });
    // 3. two credits for one day (e.g. one batch per terminal)
    open().forEach(e => {
      const W = C.filter(c => !used.has(c.k) && inWin(e, c));
      for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) if (near(W[i].amount + W[j].amount, e.amount)) { used.add(W[i].k); used.add(W[j].k); res.set(e.key, { status:"SPLIT", credits:[W[i], W[j]], diff:0 }); return; }
    });
    // 4. a credit close to the expected amount: show the difference
    open().forEach(e => {
      const W = C.filter(c => !used.has(c.k) && inWin(e, c) && Math.abs(c.amount - e.amount) <= BANK_VARIANCE_BAND(e.amount)).sort((a, b) => Math.abs(a.amount - e.amount) - Math.abs(b.amount - e.amount));
      if (W[0]) { used.add(W[0].k); res.set(e.key, { status:"VARIANCE", credits:[W[0]], diff:round2(W[0].amount - e.amount) }); }
    });
  });
  const notes = new Map(state.bankNotes.filter(n => n.site === siteCode).map(n => [n.key, n]));
  const rows = exp.map(e => {
    const r = res.get(e.key);
    let status = r?.status, note = "";
    if (!r) {
      if (!coverage || coverage < e.to) status = "PENDING";
      else if (firstLine && firstLine > e.to) status = "PENDING"; // the statements loaded start after this window
      else status = "MISSING";
    }
    if (status === "PENDING") note = !coverage ? "Waiting for a bank statement." : firstLine > e.to ? "The statements loaded start after this settlement window." : `Within its window (to ${ddmmyy(e.to)}). It updates when a later statement brings the credit.`;
    if (status === "MISSING") note = `No ${tenderLabel(e.tender)} credit between ${ddmmyy(e.from)} and ${ddmmyy(e.to)}. Check the provider statement.`;
    if (status === "VARIANCE") note = "The bank credit differs from the EOS figure. Possibly a provider fee or a late sale in the same batch; fee rules are not set yet.";
    if (status === "COMBINED") note = `One credit covers ${r.group.length} days: ${r.group.map(d => ddmmyy(d)).join(", ")}.`;
    if (status === "SPLIT") note = "Two credits on the same day add up to the EOS figure.";
    const n = notes.get(e.key);
    return { ...e, status, credits:r?.credits || [], diff:r ? r.diff : null, note, explained: n || null, open: ["VARIANCE","MISSING"].includes(status) && !n };
  });
  const unmatched = credits.filter(c => !used.has(c.k)).map(c => { const n = notes.get(c.k); return { ...c, explained:n || null, open:!n }; });
  const counts = {}; Object.keys(BANK_STATUS).forEach(k => counts[k] = 0); rows.forEach(r => counts[r.explained ? "EXPLAINED" : r.status]++);
  const sum = f => round2(rows.filter(f).reduce((a, r) => a + r.amount, 0));
  const out = { site:siteCode, rows, unmatched, credits, debits, coverage, firstLine, counts,
    expectedValue: sum(() => true), matchedValue: sum(r => ["MATCHED","COMBINED","SPLIT"].includes(r.status)),
    openCount: rows.filter(r => r.open).length + unmatched.filter(u => u.open).length };
  reconMemo = { [memoKey]: out, ...Object.fromEntries(Object.entries(reconMemo).filter(([k]) => k.endsWith("|" + dataVer))) };
  return out;
}
function bankIssueCount() { return state.role === "owner" ? userSites().reduce((a, c) => a + bankRecon(c).openCount, 0) : 0; }
function bankDayStatus(siteCode, date) {
  const rows = bankRecon(siteCode).rows.filter(r => r.date === date);
  if (!rows.length) return null;
  if (rows.some(r => r.open)) return { tone:"bad", label:`Bank: ${rows.filter(r => r.open).length} to check` };
  if (rows.some(r => r.status === "PENDING")) return { tone:"info", label:"Bank pending" };
  return { tone:"ok", label:"Bank matched" };
}
const bankPill = st => { const b = BANK_STATUS[st]; return `<span class="pill ${b.tone}">${ICON[b.icon] || ""}${esc(b.label)}</span>`; };

/* ── Import ── */
async function bankFile(file) {
  if (!file) return;
  const name = file.name || "statement.csv";
  if (/\.pdf$/i.test(name) || file.type === "application/pdf") { state.bankImport = { stage:"error", file:name, error:"PDF statements can't be read. Export the statement from internet banking as CSV and upload that file." }; return render(); }
  if (/\.(xlsx?|ods)$/i.test(name)) { state.bankImport = { stage:"error", file:name, error:"Excel files aren't supported yet. In internet banking, choose CSV as the export format." }; return render(); }
  if (file.size > 3 * 1024 * 1024) { state.bankImport = { stage:"error", file:name, error:"This file is larger than 3 MB. Export a shorter date range (for example one month)." }; return render(); }
  const buf = await file.arrayBuffer(), text = new TextDecoder("utf-8").decode(buf);
  if (/[\x00-\x08]/.test(text.slice(0, 2000))) { state.bankImport = { stage:"error", file:name, error:"This doesn't look like a CSV text file." }; return render(); }
  bankText(text, name, await sha256(buf));
}
function bankText(text, name, hash, opts = {}) {
  const rows = parseCsv(text);
  if (rows.length < 2) { state.bankImport = { stage:"error", file:name, error:"The file has no transaction rows." }; return render(); }
  const det = detectColumns(rows);
  state.bankImport = { stage:"map", file:name, sha:hash, rows, det, site: opts.site || state.bankSite, synthetic: !!opts.synthetic };
  render(); scrollTop($("#bankImportCard")?.offsetTop - 20 || 0);
}
function importPreview() {
  const bi = state.bankImport, parsed = readStatement(bi.rows, bi.det);
  const existing = new Set(bankLinesFor(bi.site).map(l => l.k)), occ = {};
  parsed.lines.forEach(l => { const base = `${l.date}|${l.desc}|${l.amount}`; occ[base] = (occ[base] || 0) + 1; l.k = lineKey(bi.site, l, occ[base]); l.dup = existing.has(l.k); });
  return parsed;
}
function viewBankImport() {
  const bi = state.bankImport; if (!bi) return "";
  if (bi.stage === "error") return `<div class="card" id="bankImportCard"><div class="banner bad" role="alert">${ICON.warn}<div><b>${esc(bi.file)} wasn't loaded</b><div class="small">${esc(bi.error)}</div></div></div><button class="btn" data-act="bankCancel">Close</button></div>`;
  if (bi.stage === "done") { const r = bi.result;
    return `<div class="card" id="bankImportCard"><div class="banner ${r.added ? "ok" : "warn"}" role="status">${r.added ? ICON.check : ICON.info}<div><b>${r.added ? `Statement loaded: ${esc(bi.file)}` : `Nothing new in ${esc(bi.file)}`}</b>
      <div class="small">${r.read} lines read: ${r.added} new, ${r.dup} already loaded and skipped${r.errors ? `, ${r.errors} not readable` : ""}. ${r.credits} credit${r.credits === 1 ? "" : "s"} and ${r.debits} debit${r.debits === 1 ? "" : "s"} (debits are listed but not matched). Period ${ddmmyy(r.from)} to ${ddmmyy(r.to)}.</div>
      ${r.newlyMatched !== undefined ? `<div class="small">${r.newlyMatched} settlement${r.newlyMatched === 1 ? "" : "s"} newly matched to a business day.</div>` : ""}</div></div><button class="btn" data-act="bankCancel">Done</button></div>`; }
  const { det } = bi, p = importPreview(), cols = [...Array(det.ncols).keys()];
  const colName = i => det.header?.[i] ? `${i + 1}: ${det.header[i]}` : `Column ${i + 1}${bi.rows[det.start]?.[i] ? ` (e.g. ${bi.rows[det.start][i].slice(0, 18)})` : ""}`;
  const sel = (k, label, optional) => `<label class="lbl small">${label}<select class="field" data-change="bankMap" data-k="${k}"><option value="">${optional ? "Not in this file" : "Choose…"}</option>${cols.map(i => `<option value="${i}" ${det.map[k] === i ? "selected" : ""}>${esc(colName(i))}</option>`).join("")}</select></label>`;
  const ok = det.map.date !== null && (det.map.amount !== null || det.map.debit !== null || det.map.credit !== null) && p.lines.length;
  const nNew = p.lines.filter(l => !l.dup).length;
  return `<div class="card" id="bankImportCard">
    <div class="row between wrap"><div><span class="eyebrow">Check the columns</span><h3>${esc(bi.file)}</h3></div><span class="pill">${bi.rows.length - det.start} rows${det.header ? " + header" : ", no header row"}</span></div>
    <p class="small muted" style="margin:0">The app found these columns. Change any that are wrong, check the preview, then load the statement into <b>${esc(SITES[bi.site].bank.account)}</b>.</p>
    <div class="map">${sel("date","Date")}${sel("desc","Description")}${sel("amount","Amount (+ in, − out)", true)}${sel("credit","Credit (money in)", true)}${sel("debit","Debit (money out)", true)}${sel("balance","Balance", true)}
      <label class="lbl small">Date order<select class="field" data-change="bankOrder"><option value="dmy" ${det.order === "dmy" ? "selected" : ""}>Day first (dd/mm/yy)</option><option value="mdy" ${det.order === "mdy" ? "selected" : ""}>Month first (mm/dd/yy)</option></select></label></div>
    ${p.errors.length ? `<div class="banner warn">${ICON.warn}<div>${p.errors.length} row${p.errors.length === 1 ? "" : "s"} can't be read and will be skipped: ${esc(p.errors.slice(0, 3).map(e => `row ${e.row} (${e.reason})`).join("; "))}${p.errors.length > 3 ? "…" : ""}</div></div>` : ""}
    ${p.lines.length ? `<div class="tbl"><table><caption class="visually-hidden">Preview of the first rows</caption><thead><tr><th>Date</th><th>Description</th><th class="n">Money in</th><th class="n">Money out</th><th>Read as</th></tr></thead><tbody>
      ${p.lines.slice(0, 8).map(l => `<tr><td class="m">${esc(ddmmyy(l.date))}</td><td>${esc(l.desc)}</td><td class="n">${l.amount > 0 ? esc(fmtNum(l.amount)) : ""}</td><td class="n">${l.amount < 0 ? esc(fmtNum(-l.amount)) : ""}</td><td class="small">${l.dup ? '<span class="pill">Already loaded</span>' : l.amount > 0 ? esc(tenderLabel(l.tender)) : '<span class="muted">Debit</span>'}</td></tr>`).join("")}
      </tbody></table></div><p class="small muted" style="margin:0">${p.lines.length} lines from ${esc(ddmmyy(p.from))} to ${esc(ddmmyy(p.to))}: ${nNew} new, ${p.lines.length - nNew} already loaded.</p>`
      : `<div class="banner bad">${ICON.warn}<div>No transactions could be read with these columns. Pick the date and amount columns above.</div></div>`}
    <div class="btnrow"><button class="btn" data-act="bankCancel">Cancel</button><button class="btn primary" data-act="bankImportGo" ${ok ? "" : "disabled"}>${ICON.upload} Load ${nNew} new line${nNew === 1 ? "" : "s"}</button></div></div>`;
}
CHANGE.bankMap = t => { const m = state.bankImport.det.map, k = t.dataset.k, v = t.value === "" ? null : +t.value; m[k] = v;
  if (k === "amount" && v !== null) { m.debit = null; m.credit = null; } if ((k === "debit" || k === "credit") && v !== null) m.amount = null; render(); };
CHANGE.bankOrder = t => { state.bankImport.det.order = t.value; render(); };
CHANGE.bankSite = t => { state.bankSite = t.value; render(); };
CHANGE.bankFileIn = t => { const f = t.files?.[0]; t.value = ""; bankFile(f); };
ACT.bankCancel = () => { state.bankImport = null; render(); };
ACT.bankImportGo = async t => {
  const bi = state.bankImport, p = importPreview(), fresh = p.lines.filter(l => !l.dup);
  t.disabled = true; t.innerHTML = '<span class="spin"></span> Loading…';
  const before = bankRecon(bi.site).rows.filter(r => r.credits.length).length;
  const res = { read:p.lines.length, added:fresh.length, dup:p.lines.length - fresh.length, errors:p.errors.length, credits:fresh.filter(l => l.amount > 0).length, debits:fresh.filter(l => l.amount < 0).length, from:p.from, to:p.to };
  if (fresh.length) {
    const now = new Date().toISOString();
    const doc = { id:newId("BST", bi.site, now.slice(0, 10)), site:bi.site, account:SITES[bi.site].bank.account, file_name:bi.file, sha256:bi.sha || null, synthetic:bi.synthetic,
      uploaded_at:now, uploaded_by:state.user.id, uploaded_by_name:state.user.name, period_from:p.from, period_to:p.to,
      columns:{ ...bi.det.map, order:bi.det.order, header:!!bi.det.header }, counts:res,
      lines: fresh.map(l => ({ k:l.k, date:l.date, desc:l.desc, amount:l.amount, balance:l.balance, tender:l.tender })) };
    try { await Store.put("bank_statements", doc); }
    catch (e) { toast(`Could not save the statement (${e?.code || "error"})`); t.disabled = false; return; }
    dataVer++;
    res.newlyMatched = Math.max(0, bankRecon(bi.site).rows.filter(r => r.credits.length).length - before);
  }
  state.bankImport = { stage:"done", file:bi.file, result:res }; render();
  toast(fresh.length ? "Bank statement loaded" : "No new lines in that file");
};
ACT.bankSample = t => { const code = t.dataset.site || state.bankSite; bankText(sampleStatementCsv(code), sampleStatementName(code), null, { site:code, synthetic:true }); };
ACT.bankSampleDl = async t => { const code = t.dataset.site || state.bankSite; const ok = await saveFile(sampleStatementName(code), sampleStatementCsv(code)); if (ok) toast("Sample statement saved"); };
ACT.bankRemove = t => { const s = state.statements.find(x => x.id === t.dataset.id); if (!s) return;
  openSheet(`<h2>Remove this statement?</h2><p class="small" style="margin:0"><b>${esc(s.file_name)}</b> (${s.lines?.length || 0} lines, ${esc(ddmmyy(s.period_from))} to ${esc(ddmmyy(s.period_to))}). Matches that rely on its lines go back to Pending or Not received. You can load the file again later.</p><div class="btnrow"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn danger" data-act="bankRemoveGo" data-id="${esc(s.id)}">Remove</button></div>`); };
ACT.bankRemoveGo = async t => { try { await Store.remove("bank_statements", t.dataset.id); dataVer++; closeSheet(); toast("Statement removed"); render(); } catch (e) { toast(`Could not remove (${e?.code || "error"})`); } };
ACT.bankFilter = t => { state.bankFilter = t.dataset.v; render(); };
ACT.bankExplain = t => {
  const key = t.dataset.key, n = state.bankNotes.find(x => x.key === key);
  openSheet(`<h2>${n ? "Explained" : "Explain this item"}</h2><p class="small muted" style="margin:0">${esc(t.dataset.label || "")}</p>
    ${n ? `<div class="banner info">${ICON.info}<div><b>${esc(n.by_name || "Owner")}</b> · ${esc(fmtStamp(n.at, SITES[n.site]?.tz))}<div class="small">${esc(n.note)}</div></div></div><div class="btnrow"><button class="btn" data-act="closeSheet">Close</button><button class="btn" data-act="bankReopen" data-id="${esc(n.id)}">Reopen</button></div>`
      : `<label class="lbl small">Note (required)<textarea class="field text" id="bnNote" rows="3" placeholder="For example: provider fee of $5.68 confirmed on the NAB merchant statement"></textarea></label>
         <div class="btnrow"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="bankExplainGo" data-key="${esc(key)}" data-site="${esc(t.dataset.site)}">Mark as explained</button></div>`}`);
};
ACT.bankExplainGo = async t => {
  const note = ($("#bnNote")?.value || "").trim(); if (!note) { $("#bnNote").setAttribute("aria-invalid", "true"); toast("Add a note to explain this item"); return; }
  const doc = { id:"BN-" + (await sha256(new TextEncoder().encode(t.dataset.key)) || String(Date.now())).slice(0, 20), key:t.dataset.key, site:t.dataset.site, status:"EXPLAINED", note, by:state.user.id, by_name:state.user.name, at:new Date().toISOString() };
  try { await Store.put("bank_notes", doc); dataVer++; closeSheet(); toast("Marked as explained"); render(); } catch (e) { toast(`Could not save (${e?.code || "error"})`); }
};
ACT.bankReopen = async t => { try { await Store.remove("bank_notes", t.dataset.id); dataVer++; closeSheet(); toast("Reopened"); render(); } catch (e) { toast(`Could not save (${e?.code || "error"})`); } };

/* ── Bank page ── */
function creditCell(r) {
  if (!r.credits.length) return `<span class="muted">None yet</span>`;
  return r.credits.map(c => `<div><span class="mono">${esc(fmtMoney(c.amount))}</span> <span class="small muted">${esc(ddmmyy(c.date))}</span><div class="small muted" style="overflow-wrap:anywhere">${esc(c.desc)}</div></div>`).join("");
}
function bankRowsHtml(rows, opts = {}) {
  if (!rows.length) return `<div class="empty">${ICON.check}<div><b>${opts.empty || "Nothing here"}</b></div></div>`;
  const act = r => `<button class="btn sm ${r.explained ? "ghost" : ""}" data-act="bankExplain" data-key="${esc(r.key)}" data-site="${esc(r.site)}" data-label="${esc(`${tenderLabel(r.tender)} · ${ddmmyy(r.date)} · expected ${fmtMoney(r.amount)}`)}">${r.explained ? "View note" : "Explain"}</button>`;
  const st = r => `${bankPill(r.explained ? "EXPLAINED" : r.status)}${r.synthetic ? ' <span class="pill">Synthetic</span>' : ""}<div class="small muted" style="margin-top:4px">${esc(r.explained ? r.explained.note : r.note)}</div>`;
  return `<div class="tbl collapse"><table><caption class="visually-hidden">Expected settlements and bank credits</caption><thead><tr>${opts.noDate ? "" : "<th>Business day</th>"}<th>Tender</th><th class="n">Expected (EOS)</th><th>Bank credit</th><th class="n">Difference</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr>${opts.noDate ? "" : `<td><button class="linkbtn" data-act="openOwner" data-id="${esc(r.reportId)}">${esc(shortDay(r.date))} ${esc(ddmmyy(r.date))}</button></td>`}<td><b>${esc(tenderLabel(r.tender))}</b><div class="small muted">Due ${esc(ddmmyy(r.from))}–${esc(ddmmyy(r.to))}</div></td><td class="n">${esc(fmtMoney(r.amount))}</td><td>${creditCell(r)}</td><td class="n" style="${r.diff ? "font-weight:700" : ""}">${r.diff === null ? "—" : esc(signed(r.diff))}</td><td style="min-width:200px">${st(r)}</td><td>${["VARIANCE","MISSING"].includes(r.status) ? act(r) : ""}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="cards-sm">${rows.map(r => `<div class="card" style="gap:6px"><div class="row between"><b>${esc(tenderLabel(r.tender))}${opts.noDate ? "" : ` · ${esc(ddmmyy(r.date))}`}</b>${bankPill(r.explained ? "EXPLAINED" : r.status)}</div>
      <div class="cmp"><div><div class="k">Expected</div><div class="v">${esc(fmtMoney(r.amount))}</div></div><div><div class="k">Bank</div><div class="v">${esc(r.credits.length ? fmtMoney(round2(r.credits.reduce((a, c) => a + c.amount, 0))) : "—")}</div></div><div><div class="k">Difference</div><div class="v">${r.diff === null ? "—" : esc(signed(r.diff))}</div></div></div>
      <div class="small muted">${esc(r.explained ? r.explained.note : r.note)}</div>${r.credits.length ? `<div class="small muted">${esc(r.credits.map(c => `${ddmmyy(c.date)} ${c.desc}`).join(" · "))}</div>` : ""}
      <div class="btnrow">${opts.noDate ? "" : `<button class="btn sm" data-act="openOwner" data-id="${esc(r.reportId)}">Open report</button>`}${["VARIANCE","MISSING"].includes(r.status) ? act(r) : ""}</div></div>`).join("")}</div>`;
}
function viewBank() {
  const sites = userSites(); if (!sites.includes(state.bankSite)) state.bankSite = sites[0];
  const code = state.bankSite, s = SITES[code], m = bankRecon(code);
  const f = state.bankFilter, rows = m.rows.slice().reverse();
  const shown = f === "issues" ? rows.filter(r => r.open) : f === "pending" ? rows.filter(r => r.status === "PENDING") : rows;
  const sts = state.statements.filter(x => x.site === code).sort((a, b) => (b.uploaded_at || "").localeCompare(a.uploaded_at || ""));
  const pct = m.expectedValue ? Math.round(m.matchedValue / m.expectedValue * 1000) / 10 : null;
  const unm = m.unmatched.slice().reverse();
  return `<div class="pagehead"><span class="crumb">Reconciliation</span><h1 class="page">Bank reconciliation</h1>
      <p class="small muted">Upload the CSV statement exported from internet banking. Card settlements and cash deposits are matched to the EOS figures staff submitted for each business day (Day 2).</p></div>
    <div class="filters">${sites.length > 1 ? `<label class="lbl">Account<select class="field" data-change="bankSite">${sites.map(c => `<option value="${c}" ${c === code ? "selected" : ""}>${esc(SITES[c].bank.account)}</option>`).join("")}</select></label>` : `<span class="pill">${esc(s.bank.account)}</span>`}
      <span class="small muted" style="padding-bottom:9px">${m.coverage ? `Statements cover ${esc(ddmmyy(m.firstLine))} to ${esc(ddmmyy(m.coverage))}` : "No statement loaded yet"}</span></div>
    ${state.bankImport ? viewBankImport() : `<div class="drop" id="bankDrop">
      <b>Upload a bank statement (CSV)</b><span class="small muted">Drop a file here or choose one. Lines already loaded are skipped, so overlapping statements are safe. PDF and Excel files can't be read yet.</span>
      <div class="btnrow" style="width:100%"><label class="btn primary" style="flex:none">${ICON.upload} Choose CSV file<input type="file" accept=".csv,text/csv,text/plain" class="visually-hidden" data-change="bankFileIn"></label>
        <button class="btn" style="flex:none" data-act="bankSample" data-site="${code}">Use the sample statement</button><button class="btn ghost" style="flex:none" data-act="bankSampleDl" data-site="${code}">${ICON.download} Download sample CSV</button></div>
      <span class="small muted">The sample statement is synthetic. It matches the synthetic November history and the Truganina 26/11/26 demo figures.</span></div>`}
    <div class="kpis">
      <div class="kpi"><span class="k">Expected settlements</span><span class="v">${esc(compactMoney(m.expectedValue))}</span><span class="s">${m.rows.length} from submitted EOS reports</span></div>
      <div class="kpi"><span class="k">Matched to the bank</span><span class="v">${pct === null ? "—" : pct + "%"}</span><span class="s">${esc(compactMoney(m.matchedValue))} of value</span></div>
      <button class="kpi" data-act="bankFilter" data-v="issues"><span class="k">Need checking</span><span class="v" style="color:${m.openCount ? "var(--bad)" : "inherit"}">${m.openCount}</span><span class="s">${m.counts.VARIANCE} variance · ${m.counts.MISSING} not received · ${m.unmatched.filter(u => u.open).length} unmatched credit${m.unmatched.filter(u => u.open).length === 1 ? "" : "s"}</span></button>
      <button class="kpi" data-act="bankFilter" data-v="pending"><span class="k">Pending</span><span class="v">${m.counts.PENDING}</span><span class="s">Still inside the settlement window</span></button>
    </div>
    <div class="seg" role="group" aria-label="Show" style="max-width:520px"><button data-act="bankFilter" data-v="issues" aria-pressed="${f === "issues"}">Need checking · ${m.rows.filter(r => r.open).length}</button><button data-act="bankFilter" data-v="pending" aria-pressed="${f === "pending"}">Pending · ${m.counts.PENDING}</button><button data-act="bankFilter" data-v="all" aria-pressed="${f === "all"}">All · ${m.rows.length}</button></div>
    ${!m.rows.length ? `<div class="empty">${ICON.bank}<div><b>No submitted EOS reports for ${esc(s.name)} yet</b></div><div class="small">Expected settlements come from submitted reports.${can("demo.load") ? ` <button class="linkbtn" data-act="loadDemo">Load the synthetic November history</button>.` : ""}</div></div>`
      : bankRowsHtml(shown, { empty: f === "issues" ? "Nothing needs checking" : "No settlements pending" })}
    <div class="two">
      <div class="card"><h3>Credits not matched to a business day</h3><p class="small muted" style="margin:0">Money received that matches no expected settlement, such as transfers or a settlement for a day with no submitted report.</p>
        ${unm.length ? `<div class="stack">${unm.slice(0, 40).map(u => `<div class="row between" style="align-items:flex-start;border-top:1px solid var(--line-2);padding-top:8px"><div class="grow"><b class="mono">${esc(fmtMoney(u.amount))}</b> <span class="small muted">${esc(ddmmyy(u.date))} · ${esc(tenderLabel(u.tender))}</span><div class="small" style="overflow-wrap:anywhere">${esc(u.desc)}</div>${u.explained ? `<div class="small muted">Explained: ${esc(u.explained.note)}</div>` : ""}</div><button class="btn sm ${u.explained ? "ghost" : ""}" data-act="bankExplain" data-key="${esc(u.k)}" data-site="${esc(code)}" data-label="${esc(`${fmtMoney(u.amount)} on ${ddmmyy(u.date)}: ${u.desc}`)}">${u.explained ? "View note" : "Explain"}</button></div>`).join("")}</div>` : `<p class="small" style="margin:0">No unmatched credits.</p>`}</div>
      <div class="card"><h3>Uploaded statements</h3>
        ${sts.length ? `<div class="stack">${sts.map(x => `<div class="row between" style="align-items:flex-start;border-top:1px solid var(--line-2);padding-top:8px"><div class="grow"><b style="overflow-wrap:anywhere">${esc(x.file_name)}</b>${x.synthetic ? ' <span class="pill">Synthetic</span>' : ""}<div class="small muted">${esc(ddmmyy(x.period_from))} to ${esc(ddmmyy(x.period_to))} · ${x.counts?.added ?? x.lines?.length} new lines, ${x.counts?.dup ?? 0} skipped</div><div class="small muted">Uploaded by ${esc(x.uploaded_by_name || "owner")}, ${esc(fmtStamp(x.uploaded_at, s.tz))}</div></div><button class="btn sm ghost" data-act="bankRemove" data-id="${esc(x.id)}" style="color:var(--danger)">Remove</button></div>`).join("")}</div>` : `<p class="small" style="margin:0">None yet.</p>`}
        <p class="small muted" style="margin:0">${m.debits.length} debit${m.debits.length === 1 ? "" : "s"} loaded (fuel invoices, fees, wages). Debits are kept but not matched in this version.</p></div>
    </div>
    <div class="note-proto"><b>Rules used (placeholders to confirm):</b> ${TENDERS.map(t => `${t.label} T+${t.lag[0]} to T+${t.lag[1]}`).join(" · ")}. Exact to the cent; a credit within ${fmtMoney(100)} or 2% is shown as a Variance. One credit can cover several consecutive days (Combined), and two credits on one day can make up one figure (Split). EFTPOS includes cash-out given at the till. ${esc(BANK_NOT_MATCHED)} One bank account per site is assumed.</div>`;
}
