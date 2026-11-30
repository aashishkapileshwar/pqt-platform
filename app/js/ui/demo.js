/* ───────────── Synthetic demo data (clearly labelled Synthetic everywhere it appears) ─────────────
   One seeded generator makes both the November EOS history and the matching sample bank statements,
   so the two always agree. Truganina 26/11/26 is left for the live staff demo (real workshop figures). */
const DEMO_HISTORY = { TRU:{ from:"2026-11-02", to:"2026-11-25", skip:[] }, WWA:{ from:"2026-11-02", to:"2026-11-26", skip:["2026-11-15"] } };
function rngFor(seed) { let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); let a = h >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PROFILE = {
  TRU: { base:46000, shop:.19, price:2.12, grades:{ "ULP 91":.30, "P95":.09, "PULP 98":.09, "Prem Diesel":.52 }, cols:{ "POS 1":.965, "POS 2":.035 },
    mix:{ "EFTPOS":.835, "Manual EFTPOS":.035, "AMEX":.004, "Motor Pass":.003, "Fleet Card":.05, "Accounts":.004 } },
  WWA: { base:7200, shop:.28, price:2.05, grades:{ "ULP 91":.35, "PULP 98":.10, "Prem Diesel":.55 }, cols:{ "Shift 1":.55, "Shift 2":.45 },
    mix:{ "EFTPOS":.80, "Manual EFTPOS":.02, "Mobil Card":.02, "AMEX":.003, "Motor Pass":.004, "Fleet Card":.04, "Accounts":.006 } }
};
const SYN_REASONS = {
  over:["Customer was given less change during the rush; refund offered when they return.","Rounding on cash sales across the shift.","Could not find the cause. Will check the CCTV tomorrow."],
  short:["A customer was given $50 too much change during the evening rush.","Gift card sale rung up as cash by mistake.","Could not find the cause. Recounted the till twice."],
  po:["Ice delivery paid in cash; the driver didn't leave a receipt.","Receipt for the hot food supplies was thrown out by mistake.","Bread paid from the till; the invoice is with the manager."]
};
function synthReport(code, date) {
  const s = SITES[code], P = PROFILE[code], r = rngFor(code + date), dow = new Date(date + "T12:00:00Z").getUTCDay();
  const pick = a => a[Math.floor(r() * a.length)];
  const total = round2(P.base * (dow === 6 ? .86 : dow === 0 ? .74 : 1) * (0.88 + r() * 0.24));
  const shop = round2(total * (P.shop * (0.9 + r() * 0.2))), fuel = round2(total - shop);
  const litresTotal = round2(fuel / (P.price * (0.97 + r() * 0.06)));
  const litres = {}; let acc = 0; const gs = Object.keys(P.grades);
  gs.forEach((g, i) => { const v = i === gs.length - 1 ? round2(litresTotal - acc) : round2(litresTotal * P.grades[g] * (0.92 + r() * 0.16)); litres[g] = v; acc = round2(acc + v); });
  const e = { id:`EOS-${code}-${date.slice(2).replace(/-/g, "")}-SYN01`, kind:"eos_report", synthetic:true, site:code, business_date:date, revision:1, operator:"Synthetic data", notes:"",
    sales:{ total, fuel, shop, litres:litresTotal }, litres, pay:{}, drive_off:{}, reasons:{}, checks_run:1 + (r() < .3 ? 1 : 0), computed:{} };
  s.payments.forEach(p => { e.pay[p] = {}; s.columns.forEach(c => e.pay[p][c] = 0); });
  s.columns.forEach(c => e.drive_off[c] = 0);
  // till variance: mostly inside ±$5, sometimes outside
  const big = r() < .16, v = big ? round2((r() < .5 ? -1 : 1) * (8 + r() * 55)) : round2((r() - .5) * 9);
  let left = total; const cols = s.columns;
  cols.forEach((c, i) => {
    const C = i === cols.length - 1 ? round2(left) : round2(total * P.cols[c]); left = round2(left - C);
    const po = i === 0 ? round2(120 + Math.floor(r() * 30) * 10) : 0;
    const xs = {};
    Object.entries(P.mix).forEach(([p, w]) => { if (!(p in e.pay)) return; let x = C * w * (p === "EFTPOS" ? 0.97 + r() * 0.06 : 0.8 + r() * 0.4); if (p === "AMEX" && r() < .6) x = 0; xs[p] = x; });
    // keep at least 4% of the column as cash, as on the paper forms
    const nc = Object.values(xs).reduce((a, b) => a + b, 0), cap = C * 0.96 - po, k = nc > cap ? cap / nc : 1;
    let noncash = 0; Object.entries(xs).forEach(([p, x]) => { const v = round2(x * k); e.pay[p][c] = v; noncash = round2(noncash + v); });
    e.pay["Paid Out"][c] = po;
    const cash = round2(C - noncash - po + (i === 0 ? v : 0));
    if (e.pay["Final Drop"]) { const fd = round2(cash * .3); e.pay["Final Drop"][c] = fd; e.pay["Safe Drop"][c] = round2(cash - fd); } else e.pay["Safe Drop"][c] = cash;
  });
  const t = tillTotals(SITES[code], e); e.computed = { row_totals:t.rowTotals, col_totals:t.colTotals, total:t.grand, variance:t.variance, drive_off_total:t.driveTotal, blanks:0 };
  // flags the staff member could not clear, as the live check would raise them
  const d = [], poTotal = round2(cols.reduce((a, c) => a + e.pay["Paid Out"][c], 0));
  if (Math.abs(t.variance) > tillTol(code)) d.push({ id:"variance", group:"shift", label:`Till ${t.variance > 0 ? "over" : "short"} by ${fmtMoney(Math.abs(t.variance))}`, entered:t.grand, expected:total, diff:t.variance, unit:"$", enteredLabel:"Payments TOTAL", expectedLabel:"Total sale", note:`Outside the ±${fmtMoney(tillTol(code))} tolerance (proposed).`, src:[], reason:pick(t.variance > 0 ? SYN_REASONS.over : SYN_REASONS.short) });
  if (r() < .12) { const gap = round2(40 + Math.floor(r() * 12) * 10); d.push({ id:"po", group:"shift", label:"Paid outs without a receipt", entered:round2(poTotal - gap), expected:poTotal, diff:-gap, unit:"$", enteredLabel:"Receipts", expectedLabel:"Paid out on POS", note:`${fmtMoney(gap)} of cash paid out of the till has no receipt.`, src:[], reason:pick(SYN_REASONS.po) }); }
  if (r() < .05) d.push({ id:`pay|Fleet Card|${cols[0]}`, group:"entry", label:`Fleet Card · ${cols[0]}`, entered:round2(e.pay["Fleet Card"][cols[0]] + 10), expected:e.pay["Fleet Card"][cols[0]], diff:10, unit:"$", note:"", src:[], reason:"Kept: the fleet docket shows a $10 manual top-up that is not on the tape." });
  e.discrepancies = d; e.status = d.length ? "FLAGGED" : "SUBMITTED";
  e.first_check = { at:null, entry_diffs: d.filter(x => x.group === "entry").length + (r() < .35 ? 1 + Math.floor(r() * 2) : 0), shift_issues: d.filter(x => x.group === "shift").length };
  e.compare_summary = { compared:16, matched:16 - d.length, entry_diffs:d.filter(x => x.group === "entry").length, shift_issues:d.filter(x => x.group === "shift").length };
  e.created_at = e.updated_at = e.submitted_at = `${addDays(date, 0)}T${code === "WWA" ? "10" : "09"}:${String(10 + Math.floor(r() * 45)).padStart(2, "0")}:00.000Z`;
  if (d.length) { // older flags are mostly worked through; recent ones are still open
    const age = daysBetween(date, "2026-11-30"), at = addDays(date, 1) + "T23:15:00.000Z";
    const st = age > 10 ? (r() < .8 ? "APPROVED" : "RESOLVED") : age > 4 ? pick(["RESOLVED","INVESTIGATING","APPROVED"]) : pick(["OPEN","OPEN","INVESTIGATING"]);
    const hist = []; if (st !== "OPEN") { hist.push({ from:"OPEN", to:"INVESTIGATING", note:"Asked the shift manager to check the paperwork.", by:"u-owner", by_name:"Demo business owner", at });
      if (st === "RESOLVED" || st === "APPROVED") hist.push({ from:"INVESTIGATING", to:"RESOLVED", note:"Cause confirmed with staff.", by:"u-owner", by_name:"Demo business owner", at:addDays(date, 2) + "T00:10:00.000Z" });
      if (st === "APPROVED") hist.push({ from:"RESOLVED", to:"APPROVED", note:"Accepted.", by:"u-owner", by_name:"Demo business owner", at:addDays(date, 2) + "T00:12:00.000Z" }); }
    if (st === "INVESTIGATING") hist.splice(1);
    e.review = { status:st, history:hist };
  }
  return e;
}
function synthHistory(code) {
  const h = DEMO_HISTORY[code], out = [];
  for (let d = h.from; d <= h.to; d = addDays(d, 1)) out.push({ date:d, skip:h.skip.includes(d), report:synthReport(code, d) });
  return out;
}

/* Sample bank statement (CSV) for a site: settlements for the synthetic history, plus the demo-day figures for Truganina 26/11/26 */
const sampleStatementName = code => `Synthetic_${SITES[code].name.replace(/\s+/g, "")}_statement_Nov2026.csv`;
function sampleStatementCsv(code) {
  const r = rngFor("bank" + code), L = [], tid = code === "TRU" ? "7731001" : "4410221";
  const add = (date, desc, amount) => { if (date <= "2026-11-30" && date >= "2026-11-02") L.push({ date, desc, amount:round2(amount) }); };
  const sum = (e, pays) => round2(pays.reduce((a, p) => a + SITES[code].columns.reduce((b, c) => b + (e.pay[p]?.[c] || 0), 0), 0));
  const days = synthHistory(code).map(x => ({ date:x.date, e:x.report }));
  if (code === "TRU") days.push({ date:"2026-11-26", e:{ pay:{ "EFTPOS":{ "POS 1":39705.14, "POS 2":1644.88 }, "Manual EFTPOS":{ "POS 1":1893.30 }, "Motor Pass":{ "POS 1":149.27 }, "Fleet Card":{ "POS 1":2445.65 }, "Safe Drop":{ "POS 1":2960.00 } } }, demo:true });
  const cashDay = d => { let x = addDays(d, 1); while (![1,3,5].includes(new Date(x + "T12:00:00Z").getUTCDay())) x = addDays(x, 1); return x; };
  const cash = {};
  days.forEach(({ date, e, demo }) => {
    const ef = sum(e, ["EFTPOS"]), dow = new Date(date + "T12:00:00Z").getUTCDay();
    if (code === "TRU" && date === "2026-11-18") { const p2 = round2(e.pay["EFTPOS"]["POS 2"]); add(addDays(date, 1), `MERCHANT SETTLEMENT TID ${tid} EFTPOS`, ef - p2); add(addDays(date, 1), "MERCHANT SETTLEMENT TID 7731002 EFTPOS", p2); }
    else add(addDays(date, 1), `MERCHANT SETTLEMENT TID ${tid} EFTPOS`, code === "TRU" && date === "2026-11-10" ? ef - 12.40 : ef);
    const man = sum(e, ["Manual EFTPOS"]); if (man) add(addDays(date, 1), `MERCHANT SETTLEMENT TID ${tid.slice(0, -1)}9 MANUAL`, demo ? 1887.62 : man);
    const am = sum(e, ["AMEX"]); if (am) add(addDays(date, 2), "AMEX SETTLEMENT AU", am);
    const mp = sum(e, ["Motor Pass"]); if (mp && !(code === "TRU" && (date === "2026-11-12" || demo))) add(addDays(date, 3), "MOTORPASS SETL PEARL ENERGY", mp);
    const mo = sum(e, ["Mobil Card"]); if (mo) add(addDays(date, 3), "MOBIL CARD SETTLEMENT", mo);
    const fl = sum(e, ["Fleet Card"]);
    if (fl) { if (dow === 6) { const sun = days.find(x => x.date === addDays(date, 1)); add(addDays(date, 3), "FLEETCARD SETTLEMENT WEEKEND", fl + (sun ? sum(sun.e, ["Fleet Card"]) : 0)); } else if (dow !== 0) add(addDays(date, 3), "FLEETCARD SETTLEMENT REF " + (7700 + Math.floor(r() * 99)), fl); }
    const cd = cashDay(date); cash[cd] = round2((cash[cd] || 0) + sum(e, ["Safe Drop","Final Drop"]));
  });
  Object.entries(cash).forEach(([d, v]) => add(d, "CASH DEPOSIT BRANCH " + (code === "TRU" ? "TRUGANINA" : "WEE WAA"), v));
  if (code === "TRU") add("2026-11-20", "TRANSFER FROM 062-000 CUSTOMER ACCOUNT", 500.00); else add("2026-11-23", "DIRECT CREDIT COUNCIL REFUND", 230.15);
  for (let d = "2026-11-03"; d <= "2026-11-30"; d = addDays(d, 7)) add(d, "BPAY FUEL SUPPLIER INVOICE", -(code === "TRU" ? 205000 : 33000) * (0.9 + r() * 0.2));
  ["2026-11-05","2026-11-19"].forEach(d => add(d, "PAYROLL WAGES", -(code === "TRU" ? 18400 : 6200) * (0.95 + r() * 0.1)));
  add("2026-11-02", "MERCHANT FEES OCTOBER", -(code === "TRU" ? 412.80 : 96.30));
  L.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  let bal = code === "TRU" ? 412000 : 86000;
  const out = ["Date,Description,Debit,Credit,Balance"];
  L.forEach(l => { bal = round2(bal + l.amount); const [y, m, d] = l.date.split("-"); out.push([`${d}/${m}/${y}`, csvCell(l.desc), l.amount < 0 ? (-l.amount).toFixed(2) : "", l.amount > 0 ? l.amount.toFixed(2) : "", bal.toFixed(2)].join(",")); });
  return out.join("\r\n") + "\r\n";
}

ACT.loadDemo = () => {
  const n = Object.keys(DEMO_HISTORY).reduce((a, c) => a + synthHistory(c).filter(x => !x.skip).length, 0);
  openSheet(`<h2>Load synthetic November history</h2><p class="small" style="margin:0">Adds ${n} made-up EOS reports for Truganina (2–25 Nov) and Wee Waa (2–26 Nov, with 15 Nov not submitted), with flags, staff notes and review statuses. Every one is marked <b>Synthetic</b>. Loading again replaces them; your own records are not changed.</p>
    <p class="small muted" style="margin:0">Then load the sample bank statement on the Bank page to see the matching.</p>
    <div class="btnrow"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="loadDemoGo">Load ${n} reports</button></div>`);
};
ACT.loadDemoGo = async t => {
  t.disabled = true; t.innerHTML = '<span class="spin"></span> Loading…';
  let n = 0, failed = 0;
  for (const code of Object.keys(DEMO_HISTORY)) for (const x of synthHistory(code)) {
    if (x.skip) continue;
    try { await Store.put("eos_reports", x.report, { defer:true }); n++; } catch { failed++; }
    if (Store.db && n % 10 === 0) t.innerHTML = `<span class="spin"></span> ${n} saved…`;
  }
  Store.flush(); closeSheet(); render();
  toast(failed ? `${n} reports loaded, ${failed} failed` : `${n} synthetic reports loaded`);
};
