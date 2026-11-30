/* Core: matching bank credits to the settlements expected from submitted EOS reports.
   Rules, not AI: every match points to the statement lines it used.
   Passes, in order, per tender:
     1. MATCHED   one credit for one business day, to the cent, inside the settlement window
     2. COMBINED  one credit for 2–4 consecutive business days (e.g. a weekend settled on Monday)
     3. SPLIT     two credits that add up to one business day (e.g. one batch per terminal)
     4. VARIANCE  the closest credit inside the window and inside the variance band
     5. otherwise PENDING (window still open, or no statement covers it) or MISSING (window closed, nothing came) */
(function (root, factory) {
  const P = typeof module === "object" && module.exports ? require("./primitives.js") : root;
  const api = factory(P);
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function (P) {
  const { isNum, round2, addDays, daysBetween } = P;
  const MATCHED_STATUSES = ["MATCHED", "COMBINED", "SPLIT"];

  // reports: latest submitted EOS reports for one site. site: { columns }. tenders: [{ k, pays:[payment rows], lag:[from, to] }]
  function expectedSettlements(reports, siteCode, site, tenders) {
    const out = [];
    reports.forEach(r => {
      tenders.forEach(t => {
        let amt = 0, any = false;
        t.pays.forEach(p => site.columns.forEach(c => { const v = r.pay?.[p]?.[c]; if (isNum(v)) { amt += v; any = true; } }));
        amt = round2(amt);
        if (any && amt > 0) out.push({ key:`${siteCode}|${r.business_date}|${t.k}`, site:siteCode, date:r.business_date, tender:t.k, amount:amt,
          reportId:r.id, synthetic:!!r.synthetic, from:addDays(r.business_date, t.lag[0]), to:addDays(r.business_date, t.lag[1]) });
      });
    });
    const order = k => tenders.findIndex(t => t.k === k);
    return out.sort((a, b) => a.date.localeCompare(b.date) || order(a.tender) - order(b.tender));
  }

  // expected: from expectedSettlements. lines: statement lines { k, date, desc, amount, tender } sorted by date.
  // band(amount): how far a credit may be from the expected amount and still count as a Variance. notes: [{ key, ... }] explanations.
  function matchSettlements({ expected, lines, tenders, band, notes = [] }) {
    const credits = lines.filter(l => l.amount > 0), debits = lines.filter(l => l.amount < 0);
    const coverage = lines.length ? lines[lines.length - 1].date : null;
    const firstLine = lines.length ? lines[0].date : null;
    const used = new Set(), res = new Map();
    const inWin = (e, c) => c.date >= e.from && c.date <= e.to;
    const near = (a, b) => Math.abs(a - b) <= 0.005;
    tenders.forEach(t => {
      const E = expected.filter(e => e.tender === t.k), C = credits.filter(c => c.tender === t.k);
      const open = () => E.filter(e => !res.has(e.key));
      // 1. exact
      E.forEach(e => { const c = C.find(c => !used.has(c.k) && inWin(e, c) && near(c.amount, e.amount)); if (c) { used.add(c.k); res.set(e.key, { status:"MATCHED", credits:[c], diff:0 }); } });
      // 2. combined
      C.filter(c => !used.has(c.k)).forEach(c => {
        const O = open().filter(e => e.from <= c.date && addDays(e.to, 3) >= c.date);
        for (let i = 0; i < O.length && !used.has(c.k); i++) for (let len = 2; len <= 4 && i + len <= O.length; len++) {
          const run = O.slice(i, i + len);
          if (daysBetween(run[0].date, run[run.length - 1].date) > len + 1) break;
          const sum = round2(run.reduce((a, e) => a + e.amount, 0));
          if (near(sum, c.amount)) { used.add(c.k); run.forEach(e => res.set(e.key, { status:"COMBINED", credits:[c], diff:0, group:run.map(x => x.date) })); break; }
        }
      });
      // 3. split
      open().forEach(e => {
        const W = C.filter(c => !used.has(c.k) && inWin(e, c));
        for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++)
          if (near(W[i].amount + W[j].amount, e.amount)) { used.add(W[i].k); used.add(W[j].k); res.set(e.key, { status:"SPLIT", credits:[W[i], W[j]], diff:0 }); return; }
      });
      // 4. variance
      open().forEach(e => {
        const W = C.filter(c => !used.has(c.k) && inWin(e, c) && Math.abs(c.amount - e.amount) <= band(e.amount))
          .sort((a, b) => Math.abs(a.amount - e.amount) - Math.abs(b.amount - e.amount));
        if (W[0]) { used.add(W[0].k); res.set(e.key, { status:"VARIANCE", credits:[W[0]], diff:round2(W[0].amount - e.amount) }); }
      });
    });
    const noteBy = new Map(notes.map(n => [n.key, n]));
    const rows = expected.map(e => {
      const r = res.get(e.key);
      let status = r?.status, pendingReason = null;
      if (!r) {
        if (!coverage) { status = "PENDING"; pendingReason = "no_statement"; }
        else if (firstLine > e.to) { status = "PENDING"; pendingReason = "before_coverage"; }
        else if (coverage < e.to) { status = "PENDING"; pendingReason = "in_window"; }
        else status = "MISSING";
      }
      const n = noteBy.get(e.key) || null;
      return { ...e, status, pendingReason, credits:r?.credits || [], diff:r ? r.diff : null, group:r?.group || null,
        explained:n, open:["VARIANCE", "MISSING"].includes(status) && !n };
    });
    const unmatched = credits.filter(c => !used.has(c.k)).map(c => { const n = noteBy.get(c.k) || null; return { ...c, explained:n, open:!n }; });
    const counts = { MATCHED:0, COMBINED:0, SPLIT:0, VARIANCE:0, PENDING:0, MISSING:0, EXPLAINED:0 };
    rows.forEach(r => counts[r.explained ? "EXPLAINED" : r.status]++);
    const sum = f => round2(rows.filter(f).reduce((a, r) => a + r.amount, 0));
    return { rows, unmatched, credits, debits, coverage, firstLine, counts,
      expectedValue:sum(() => true), matchedValue:sum(r => MATCHED_STATUSES.includes(r.status)),
      openCount:rows.filter(r => r.open).length + unmatched.filter(u => u.open).length };
  }

  // The variance band from settings: max($min, pct% of the expected amount)
  const varianceBand = (min, pct) => amount => Math.max(min, Math.abs(amount) * pct / 100);

  return { expectedSettlements, matchSettlements, varianceBand, MATCHED_STATUSES };
});
