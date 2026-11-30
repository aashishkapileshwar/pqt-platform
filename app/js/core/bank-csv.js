/* Core: reading a CSV bank statement. Pure functions, no page or storage.
   Works with or without a header row, signed amounts or separate Debit and Credit columns,
   dd/mm/yy, d Mon yy or ISO dates, and $, commas, brackets and CR/DR on amounts. */
(function (root, factory) {
  const P = typeof module === "object" && module.exports ? require("./primitives.js") : root;
  const api = factory(P);
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function (P) {
  const { isNum, round2 } = P;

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
function readStatement(rows, det, tenders) {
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
    lines.push({ date, desc: desc.replace(/\s+/g, " ").trim(), amount, balance, tender: amount > 0 ? classifyCredit(desc, tenders) : null, row: rowNo });
  });
  const ds = lines.map(l => l.date).sort();
  return { lines, errors, from: ds[0] || null, to: ds[ds.length - 1] || null };
}
const TENDER_ORDER = ["manual","amex","motorpass","fleet","mobil","cash","eftpos"];
function classifyCredit(desc, tenders) {
  for (const k of TENDER_ORDER) { const t = tenders.find(x => x.k === k); if (t && t.match.test(desc) && !(t.not && t.not.test(desc))) return k; }
  return null;
}
// Same date, description, amount and running balance = the same bank line. Without a balance, the nth identical line in a file counts as different.
const lineKey = (siteCode, l, occ) => `${siteCode}|${l.date}|${l.desc.toUpperCase()}|${l.amount.toFixed(2)}|${isNum(l.balance) ? l.balance.toFixed(2) : "#" + occ}`;

  return { parseCsv, parseDateAU, parseAmount, detectColumns, readStatement, classifyCredit, lineKey, TENDER_ORDER };
});
