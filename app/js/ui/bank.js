/* ───────────── Bank reconciliation (Day 2): read a CSV bank statement, match settlements to submitted EOS reports ─────────────
   Read only. Nothing is sent to the bank. Rules, not AI: every match can be traced to a line in the statement. */

const tenderLabel = k => TENDERS.find(t => t.k === k)?.label || "Other credit";

/* ── Matching: the rules are in core/bank-match.js, run by UC.reconcileBank. This adds the words shown on screen. ── */
let reconMemo = {};
const bankLinesFor = siteCode => UC.bankLines(siteCode);
function bankNoteText(r) {
  if (r.status === "PENDING") return r.pendingReason === "no_statement" ? "Waiting for a bank statement." : r.pendingReason === "before_coverage" ? "The statements loaded start after this settlement window." : `Within its window (to ${ddmmyy(r.to)}). It updates when a later statement brings the credit.`;
  if (r.status === "MISSING") return `No ${tenderLabel(r.tender)} credit between ${ddmmyy(r.from)} and ${ddmmyy(r.to)}. Check the provider statement.`;
  if (r.status === "VARIANCE") return "The bank credit differs from the EOS figure. Possibly a provider fee or a late sale in the same batch; fee rules are not set yet.";
  if (r.status === "COMBINED") return `One credit covers ${r.group.length} days: ${r.group.map(d => ddmmyy(d)).join(", ")}.`;
  if (r.status === "SPLIT") return "Two credits on the same day add up to the EOS figure.";
  return "";
}
function bankRecon(siteCode) {
  const memoKey = `${siteCode}|${dataVer}`;
  if (reconMemo[memoKey]) return reconMemo[memoKey];
  const out = UC.reconcileBank(siteCode, latestReports());
  out.rows.forEach(r => { r.note = bankNoteText(r); });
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
  const bi = state.bankImport, parsed = readStatement(bi.rows, bi.det, TENDERS);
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
    try { await UC.importStatement({ site:bi.site, fileName:bi.file, sha:bi.sha, synthetic:bi.synthetic, columns:{ ...bi.det.map, order:bi.det.order, header:!!bi.det.header }, lines:p.lines, counts:res }); }
    catch (e) { toast(e?.message && e.code === "forbidden" ? e.message : `Could not save the statement (${e?.code || "error"})`); t.disabled = false; return; }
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
  const id = "BN-" + (await sha256(new TextEncoder().encode(t.dataset.key)) || String(Date.now())).slice(0, 20);
  try { await UC.explainBankItem(id, t.dataset.key, t.dataset.site, note); dataVer++; closeSheet(); toast("Marked as explained"); render(); } catch (e) { toast(e?.code === "forbidden" ? e.message : `Could not save (${e?.code || "error"})`); }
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
    <div class="note-proto"><b>Rules used (placeholders to confirm):</b> ${TENDERS.map(t => `${t.label} T+${t.lag[0]} to T+${t.lag[1]}`).join(" · ")}. Exact to the cent; a credit within ${fmtMoney(SETTINGS.bank.varianceMin)} or ${SETTINGS.bank.variancePct}% is shown as a Variance. The administrator sets these in Rules. One credit can cover several consecutive days (Combined), and two credits on one day can make up one figure (Split). EFTPOS includes cash-out given at the till. ${esc(BANK_NOT_MATCHED)} One bank account per site is assumed.</div>`;
}
