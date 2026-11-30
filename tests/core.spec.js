/* Unit tests for the core business rules. The same file runs in Node (tests/run-node.js, used by CI)
   and in a browser (tests/index.html), because core files have no page or storage code.
   spec(t, C): t.test(name, fn), t.eq(actual, expected), t.ok(value, message), t.throws(fn, code); C = all core exports. */
function spec(t, C) {
  const { eq, ok } = t;

  /* ── EOS till rules ── */
  const site = { columns:["POS 1", "POS 2"], payments:["EFTPOS", "Paid In", "Paid Out", "Safe Drop"] };
  t.test("till: TOTAL adds payments, paid out and safe drop, and takes off paid in", () => {
    const r = C.tillTotals(site, { pay:{ EFTPOS:{ "POS 1":100, "POS 2":50 }, "Paid In":{ "POS 1":10, "POS 2":0 }, "Paid Out":{ "POS 1":5, "POS 2":0 }, "Safe Drop":{ "POS 1":20, "POS 2":0 } }, sales:{ total:160, fuel:100, shop:60, litres:50 } });
    eq(r.colTotals["POS 1"], 115); eq(r.grand, 165); eq(r.variance, 5); eq(r.blankPay, 0);
  });
  t.test("till: a blank is not provided, never $0", () => {
    const r = C.tillTotals(site, { pay:{ EFTPOS:{ "POS 1":100 } }, sales:{ total:100 } });
    eq(r.blankPay, 7); ok(r.blanks.includes("Fuel sale"));
    eq(C.tillTotals(site, { pay:{}, sales:{ total:100 } }).variance, null);
  });
  t.test("till: tolerance bands", () => {
    eq(C.tillBand(5, 5), "ok"); eq(C.tillBand(-5.01, 5), "warn"); eq(C.tillBand(20.01, 5), "bad"); eq(C.tillBand(null, 5), null);
    ok(C.withinTolerance(-4.99, 5)); ok(!C.withinTolerance(null, 5));
  });

  /* ── Bank CSV reading ── */
  t.test("csv: amounts with $, commas, brackets, CR/DR; text is not an amount", () => {
    eq(C.parseAmount("$1,234.50"), 1234.5); eq(C.parseAmount("(12.40)"), -12.4); eq(C.parseAmount("50.00 DR"), -50);
    eq(C.parseAmount("75 CR"), 75); eq(C.parseAmount("AUD 9.99"), 9.99); eq(C.parseAmount("TID 7731001"), null); eq(C.parseAmount(""), null);
  });
  t.test("csv: Australian dates, ISO and named months; impossible dates rejected", () => {
    eq(C.parseDateAU("03/11/26"), "2026-11-03"); eq(C.parseDateAU("2026-11-03"), "2026-11-03"); eq(C.parseDateAU("3 Nov 2026"), "2026-11-03");
    eq(C.parseDateAU("11/03/2026", "mdy"), "2026-11-03"); eq(C.parseDateAU("31/02/26"), null); eq(C.parseDateAU("hello"), null);
  });
  t.test("csv: quoted cells and other delimiters", () => {
    eq(C.parseCsv('a,"b, c","d ""e"""\n1,2,3'), [["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
    eq(C.parseCsv("a;b\n1;2")[1], ["1", "2"]);
  });
  const tenders = [
    { k:"eftpos", label:"EFTPOS", pays:["EFTPOS"], lag:[1, 3], match:/(MERCHANT|EFTPOS|NAB).*(SETTLE|SETL|STLMT)/i, not:/MANUAL|AMEX/i },
    { k:"amex", label:"AMEX", pays:["AMEX"], lag:[1, 4], match:/AMEX/i },
    { k:"cash", label:"Cash", pays:["Safe Drop"], lag:[0, 4], match:/CASH DEP/i }
  ];
  t.test("csv: header row with Debit and Credit columns", () => {
    const rows = C.parseCsv("Date,Description,Debit,Credit,Balance\n02/11/26,NAB MERCHANT SETTLEMENT,,1000.00,5000.00\n02/11/26,FUEL SUPPLIER,250.00,,4750.00");
    const det = C.detectColumns(rows), st = C.readStatement(rows, det, tenders);
    eq(det.map.date, 0); eq(det.map.desc, 1); eq(det.map.debit, 2); eq(det.map.credit, 3);
    eq(st.lines.map(l => l.amount), [1000, -250]); eq(st.lines[0].tender, "eftpos"); eq(st.lines[1].tender, null);
  });
  t.test("csv: no header row, signed amount (NAB style)", () => {
    const rows = C.parseCsv("02 Nov 26,1000.00,,,MERCHANT SETTLEMENT TID 7731001,5000.00\n03 Nov 26,-80.00,,,BANK FEE,4920.00");
    const det = C.detectColumns(rows), st = C.readStatement(rows, det, tenders);
    eq(det.map.amount, 1); eq(det.map.desc, 4); eq(det.map.balance, 5); eq(st.lines.length, 2); eq(st.errors.length, 0);
  });
  t.test("csv: classify credits; manual EFTPOS isn't plain EFTPOS", () => {
    eq(C.classifyCredit("AMEX SETTLEMENT", tenders), "amex"); eq(C.classifyCredit("NAB MANUAL EFTPOS SETTLEMENT", tenders), null);
    eq(C.classifyCredit("CASH DEPOSIT BRANCH", tenders), "cash");
  });
  t.test("csv: the same line in two statements has the same key (duplicates skipped)", () => {
    const l = { date:"2026-11-02", desc:"Merchant settlement", amount:1000, balance:5000 };
    eq(C.lineKey("TRU", l, 1), C.lineKey("TRU", { ...l }, 2)); ok(C.lineKey("TRU", l, 1) !== C.lineKey("WWA", l, 1));
  });

  /* ── Bank matching ── */
  const siteB = { columns:["POS 1"] };
  const rep = (date, eftpos, extra = {}) => ({ id:"R" + date, business_date:date, pay:{ EFTPOS:{ "POS 1":eftpos }, ...extra } });
  const line = (k, date, amount, tender = "eftpos") => ({ k, date, desc:"x", amount, tender });
  const band = C.varianceBand(100, 2);
  const run = (reports, lines, notes) => C.matchSettlements({ expected:C.expectedSettlements(reports, "TRU", siteB, tenders), lines, tenders, band, notes });
  t.test("match: exact to the cent inside the window", () => {
    const m = run([rep("2026-11-02", 1000)], [line("a", "2026-11-03", 1000)]);
    eq(m.rows[0].status, "MATCHED"); eq(m.unmatched.length, 0); eq(m.matchedValue, 1000);
  });
  t.test("match: a credit outside the window doesn't match", () => {
    const m = run([rep("2026-11-02", 1000)], [line("y", "2026-11-01", 5, "amex"), line("a", "2026-11-10", 1000)]);
    eq(m.rows[0].status, "MISSING"); eq(m.unmatched.length, 2);
  });
  t.test("match: one credit for a weekend (combined)", () => {
    const m = run([rep("2026-11-07", 300), rep("2026-11-08", 200)], [line("a", "2026-11-09", 500)]);
    eq(m.rows.map(r => r.status), ["COMBINED", "COMBINED"]); eq(m.rows[0].group, ["2026-11-07", "2026-11-08"]);
  });
  t.test("match: two credits for one day (split)", () => {
    const m = run([rep("2026-11-02", 1000)], [line("a", "2026-11-03", 600), line("b", "2026-11-03", 400)]);
    eq(m.rows[0].status, "SPLIT"); eq(m.rows[0].credits.length, 2);
  });
  t.test("match: close but not exact is a variance with the difference", () => {
    const m = run([rep("2026-11-02", 1000)], [line("a", "2026-11-03", 994.32)]);
    eq(m.rows[0].status, "VARIANCE"); eq(m.rows[0].diff, -5.68); ok(m.rows[0].open); eq(m.openCount, 1);
  });
  t.test("match: pending while the window is open; not received after it", () => {
    eq(run([rep("2026-11-02", 1000)], []).rows[0].pendingReason, "no_statement");
    const m = run([rep("2026-11-02", 1000)], [line("z", "2026-11-03", 5, "amex")]);
    eq(m.rows[0].status, "PENDING"); eq(m.rows[0].pendingReason, "in_window");
    eq(run([rep("2026-11-02", 1000)], [line("y", "2026-11-02", 5, "amex"), line("z", "2026-11-06", 5, "amex")]).rows[0].status, "MISSING");
    eq(run([rep("2026-11-02", 1000)], [line("z", "2026-11-06", 5, "amex")]).rows[0].pendingReason, "before_coverage");
  });
  t.test("match: an explained item is no longer open", () => {
    const m = run([rep("2026-11-02", 1000)], [line("a", "2026-11-03", 994.32)], [{ key:"TRU|2026-11-02|eftpos", note:"fee" }]);
    eq(m.counts.EXPLAINED, 1); eq(m.openCount, 0);
  });
  t.test("match: zero or blank tenders expect nothing", () => {
    eq(C.expectedSettlements([rep("2026-11-02", 0), { id:"x", business_date:"2026-11-03", pay:{} }], "TRU", siteB, tenders).length, 0);
  });

  /* ── Review workflow ── */
  const actor = { id:"u1", name:"Owner" }, at = "2026-11-30T00:00:00Z";
  t.test("review: flagged reports start Open; notes are required; history is kept", () => {
    const r = { id:"R", status:"FLAGGED" };
    eq(C.reviewStatus(r), "OPEN"); ok(C.needsReview(r));
    t.throws(() => C.applyReview(r, "INVESTIGATING", " ", actor, at), "note_required");
    const r2 = C.applyReview(r, "INVESTIGATING", "Checking with staff", actor, at);
    eq(r2.review.status, "INVESTIGATING"); eq(r2.review.history.length, 1); eq(r.review, undefined);
  });
  t.test("review: moves follow the workflow, and Approved can be reopened", () => {
    const r = { id:"R", status:"FLAGGED" };
    t.throws(() => C.applyReview(r, "APPROVED", "skip", actor, at), "not_allowed");
    let x = C.applyReview(r, "RESOLVED", "found it", actor, at);
    x = C.applyReview(x, "APPROVED", "ok", actor, at); ok(x.owner_review); ok(!C.needsReview(x));
    x = C.applyReview(x, "OPEN", "reopened", actor, at); eq(C.reviewStatus(x), "OPEN"); eq(x.review.history.length, 3);
  });

  /* ── Settings ── */
  const seed = { sites:{ TRU:{ name:"Truganina", bank:{ account:"Op account" } }, WWA:{ name:"Wee Waa", bank:{ account:"" } } },
    users:[{ id:"a", name:"Admin", email:"admin@example.com", role:"admin", sites:[] }, { id:"o", name:"Owner", email:"owner@example.com", role:"owner", sites:["TRU"] },
      { id:"s", name:"Staff", email:"s@example.com", role:"staff", sites:["TRU"] }],
    tenders, tolerance:5, varianceMin:100, variancePct:2 };
  const D = C.defaultSettings(seed), copy = o => JSON.parse(JSON.stringify(o));
  t.test("settings: defaults come from the configuration", () => {
    eq(D.version, 0); eq(D.sites.TRU.tillTolerance, 5); eq(D.bank.windows.amex, [1, 4]); eq(C.validateSettings(D, { actorId:"a" }), []);
  });
  t.test("settings: limits, account numbers and windows are checked", () => {
    const s = copy(D); s.sites.TRU.tillTolerance = 500; s.sites.WWA.bankAccount = "083-004 12345678"; s.bank.windows.amex = [4, 1];
    const paths = C.validateSettings(s, { actorId:"a" }).map(e => e.path);
    ok(paths.includes("sites.TRU.tillTolerance")); ok(paths.includes("sites.WWA.bankAccount")); ok(paths.includes("bank.windows.amex"));
  });
  t.test("settings: users need a unique email and a site; admins can't lock themselves out", () => {
    const s = copy(D); s.users.push({ id:"n", name:"New", email:"S@example.com", role:"staff", sites:[] });
    const paths = C.validateSettings(s, { actorId:"a" }).map(e => e.path);
    ok(paths.includes("users.n.email")); ok(paths.includes("users.n.sites"));
    const s2 = copy(D); s2.users[0].active = false;
    ok(C.validateSettings(s2, { actorId:"a" }).some(e => e.path === "users"));
  });
  t.test("settings: changes are listed and a version needs a note", () => {
    const s = copy(D); s.sites.TRU.tillTolerance = 10; s.users[2].active = false;
    const ch = C.diffSettings(D, s);
    eq(ch.map(c => c.path), ["sites.TRU.tillTolerance", "users.s.active"]); eq(ch[0].to, "$10.00");
    t.throws(() => C.newVersion(D, s, { note:"", actor:{ id:"a" }, at, changes:ch }), "note_required");
    const v = C.newVersion(D, s, { note:"agreed", actor:{ id:"a", name:"Admin" }, at, changes:ch });
    eq(v.version, 1); eq(v.settings.version, 1);
    eq(C.currentSettings([v], D).sites.TRU.tillTolerance, 10); eq(C.currentSettings([], D).version, 0);
  });
  t.test("settings: an older saved version gains new sites and tenders from the defaults", () => {
    const old = copy(D); delete old.sites.WWA; delete old.bank.windows.cash;
    const cur = C.currentSettings([{ version:3, settings:old }], D);
    ok(cur.sites.WWA); eq(cur.bank.windows.cash, [0, 4]); eq(cur.version, 3);
  });

  /* ── Locks and change history ── */
  const rpt = (id, status, extra = {}) => ({ id, site:"TRU", business_date:"2026-11-26", status, ...extra });
  t.test("lock: a submitted report can't be saved again, amended or replaced", () => {
    const stored = [rpt("E1", "FLAGGED")];
    t.throws(() => C.assertCanSaveEos(stored, rpt("E1", "DRAFT")), "locked");
    t.throws(() => C.assertCanSaveEos(stored, rpt("E2", "DRAFT")), "locked");
    t.throws(() => C.assertCanSaveEos([], rpt("E3", "DRAFT", { revision:2 })), "locked");
    C.assertCanSaveEos([rpt("E1", "DRAFT")], rpt("E1", "SUBMITTED")); // a draft can still be submitted
    ok(C.dayLocked(stored, "TRU", "2026-11-26")); ok(!C.dayLocked(stored, "WWA", "2026-11-26")); ok(!C.dayLocked([rpt("E1", "DRAFT")], "TRU", "2026-11-26"));
  });
  t.test("lock: no receipt changes once the day is submitted or the receipt is confirmed", () => {
    const rec = { id:"R1", site:"TRU", business_date:"2026-11-26", status:"READ", key_fields_confirmed:{ amount:210 } };
    t.throws(() => C.assertCanSaveReceipt([rpt("E1", "SUBMITTED")], [], rec), "locked");
    C.assertCanSaveReceipt([rpt("E1", "DRAFT")], [], rec);
    const conf = { ...rec, status:"CONFIRMED" };
    t.throws(() => C.assertCanSaveReceipt([], [conf], { ...conf, key_fields_confirmed:{ amount:21 } }), "locked");
  });
  t.test("history: changed figures are recorded, first entries are not", () => {
    const site = { grades:["ULP 91"], payments:["EFTPOS"], columns:["POS 1"] };
    const e = { sales:{ total:100 }, litres:{}, pay:{ EFTPOS:{ "POS 1":null } }, reasons:{} };
    const before = C.eosValues(site, e);
    e.sales.total = 110; e.pay.EFTPOS["POS 1"] = 50;
    const ch = C.auditChanges(before, C.eosValues(site, e), { actor:{ id:"u1", name:"Staff" }, at, phase:"after_check" });
    eq(ch.length, 1); eq([ch[0].field, ch[0].label, ch[0].from, ch[0].to, ch[0].by, ch[0].phase], ["sales|total", "Total sale", 100, 110, "u1", "after_check"]);
    eq(C.auditChanges({ "pay|EFTPOS|POS 1":50 }, { "pay|EFTPOS|POS 1":null }, { at })[0].to, null); // clearing a figure counts
    eq(C.auditLabel("pay|Manual EFTPOS|POS 2"), "Manual EFTPOS · POS 2");
    const sum = C.auditSummary([...ch, C.auditEvent("check", "", { at })]); eq([sum.edits, sum.afterCheck, sum.checks], [1, 1, 1]);
  });
  t.test("history: receipt figures changed from the AI reading", () => {
    const ch = C.receiptChanges({ amount:"210.00", description:"Hot food", receipt_no:null }, { amount:21, description:"Hot food", receipt_no:"#1" }, { actor:{ id:"u1" }, at });
    eq(ch.map(c => [c.field, c.from, c.to]), [["amount", "210.00", 21]]);
  });

  /* ── Reading accuracy ── */
  t.test("accuracy: counts fields the staff corrected", () => {
    const a = C.readingAccuracy([
      { id:"1", status:"CONFIRMED", document_type:"PAID_OUT", extraction:{ result:{ key_fields:{ amount:"210.00", description:"Hot food" } } }, key_fields_confirmed:{ amount:210, description:"hot food" } },
      { id:"2", status:"CONFIRMED", document_type:"PAID_OUT", extraction:{ result:{ key_fields:{ amount:"21.00" } } }, key_fields_confirmed:{ amount:210 } },
      { id:"3", status:"READ", extraction:{ result:{ key_fields:{ amount:"5" } } } }]);
    eq(a.docs, 2); eq(a.read, 3); eq(a.corrected, 1); eq(a.accuracy, 66.7); eq(a.corrections[0].field, "amount");
  });
}
if (typeof module === "object" && module.exports) module.exports = spec;
