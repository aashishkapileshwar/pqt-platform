/* Core: submitted reports are final, and every change staff make is kept.
   - Once a day's EOS report is submitted it can't be changed or replaced, and that day's receipts can't be
     added to or edited. Fixing a submitted report is for the business owner, through the review notes.
   - While a report is a draft, each figure staff change (not the first time they type it) is recorded:
     who, when, the field, the old and new value, and whether it was before or after the check against the receipts.
   - For receipts, each figure staff change from what the AI read is recorded when they confirm. */
(function (root, factory) {
  const P = typeof module === "object" && module.exports ? require("./primitives.js") : root;
  const api = factory(P);
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function (P) {
  const { isNum, parseNum } = P;

  class LockedError extends Error { constructor(message) { super(message); this.code = "locked"; } }

  const blank = v => v === null || v === undefined || (typeof v === "string" && v.trim() === "");
  function sameValue(a, b) {
    if (blank(a) && blank(b)) return true;
    if (blank(a) !== blank(b)) return false;
    const x = parseNum(a), y = parseNum(b); // "210.00" and 210 are the same figure
    if (isNum(x) && isNum(y)) return Math.abs(x - y) < 0.005;
    return String(a).trim() === String(b).trim();
  }

  /* ── Locks ── */
  const isSubmitted = report => !!report && !!report.status && report.status !== "DRAFT";
  // A day is locked once any report for that site and day has been submitted
  const dayLocked = (reports, site, date) => reports.some(r => r.site === site && r.business_date === date && isSubmitted(r));
  function assertCanSaveEos(reports, doc) {
    const stored = reports.find(r => r.id === doc.id);
    if (isSubmitted(stored)) throw new LockedError("This report has been submitted and can't be changed.");
    if (reports.some(r => r.id !== doc.id && r.site === doc.site && r.business_date === doc.business_date && isSubmitted(r)))
      throw new LockedError("A report for this site and day has already been submitted.");
    if ((doc.revision || 1) > 1 && !stored) throw new LockedError("Submitted reports can't be amended.");
  }
  function assertCanSaveReceipt(reports, receipts, doc) {
    if (dayLocked(reports, doc.site, doc.business_date)) throw new LockedError("The EOS report for this day has been submitted, so its receipts can't be added or changed.");
    const stored = receipts.find(r => r.id === doc.id);
    if (stored?.status === "CONFIRMED" && JSON.stringify(stored.key_fields_confirmed) !== JSON.stringify(doc.key_fields_confirmed))
      throw new LockedError("Confirmed receipt figures can't be changed.");
  }

  /* ── EOS entries ── */
  // Every value staff type on the EOS report, keyed by a stable path
  function eosValues(site, e) {
    const out = {};
    ["total", "fuel", "shop", "litres"].forEach(k => { out[`sales|${k}`] = e.sales?.[k] ?? null; });
    site.grades.forEach(g => { out[`litres|${g}`] = e.litres?.[g] ?? null; });
    site.payments.forEach(p => site.columns.forEach(c => { out[`pay|${p}|${c}`] = e.pay?.[p]?.[c] ?? null; }));
    site.columns.forEach(c => { out[`drive|${c}`] = e.drive_off?.[c] ?? null; });
    out.operator = e.operator || null; out.notes = e.notes || null;
    Object.entries(e.reasons || {}).forEach(([id, v]) => { out[`reason|${id}`] = v || null; });
    return out;
  }
  const SALES_LABEL = { total:"Total sale", fuel:"Fuel sale", shop:"Shop sale", litres:"Total litres" };
  function auditLabel(path) {
    const p = String(path).split("|");
    if (p[0] === "sales") return SALES_LABEL[p[1]] || p[1];
    if (p[0] === "litres") return `${p[1]} litres`;
    if (p[0] === "pay") return `${p[1]} · ${p[2]}`;
    if (p[0] === "drive") return `Drive off · ${p[1]}`;
    if (p[0] === "reason") return "Explanation for a flag";
    if (p[0] === "notes") return "Notes";
    if (p[0] === "operator") return "Operator name";
    return path;
  }
  // Changes to values that were already entered. Typing a figure into a blank cell for the first time isn't an amendment.
  function auditChanges(before, after, { actor, at, action = "edit", phase }) {
    const out = [];
    Object.keys({ ...before, ...after }).forEach(field => {
      const a = before[field] ?? null, b = after[field] ?? null;
      if (blank(a) || sameValue(a, b)) return;
      out.push({ at, by:actor?.id || null, by_name:actor?.name || "", action, field, label:auditLabel(field), from:a, to:blank(b) ? null : b, phase:phase || null });
    });
    return out;
  }
  const auditEvent = (action, detail, { actor, at }) => ({ at, by:actor?.id || null, by_name:actor?.name || "", action, detail:detail || "" });

  /* ── Receipts ── */
  // Each key figure staff changed from the AI reading (or from their own earlier entry), at confirmation
  function receiptChanges(readFields, confirmedFields, { actor, at, labelOf = f => f }) {
    const out = [];
    Object.keys({ ...(readFields || {}), ...(confirmedFields || {}) }).forEach(f => {
      if (f === "fuel_grades") return;
      const a = readFields?.[f] ?? null, b = confirmedFields?.[f] ?? null;
      if (blank(a) || sameValue(a, b)) return; // filling in a figure the reading left blank isn't a change
      out.push({ at, by:actor?.id || null, by_name:actor?.name || "", action:"correct", field:f, label:labelOf(f), from:a, to:b });
    });
    return out;
  }

  // For the owner: how much staff changed, and how much of it after seeing the differences
  function auditSummary(audit = []) {
    const edits = audit.filter(a => a.field);
    return { edits:edits.length, afterCheck:edits.filter(a => a.phase === "after_check").length,
      fields:[...new Set(edits.map(a => a.field))].length, checks:audit.filter(a => a.action === "check").length };
  }

  return { LockedError, isSubmitted, dayLocked, assertCanSaveEos, assertCanSaveReceipt, eosValues, auditLabel, auditChanges, auditEvent, receiptChanges, auditSummary, sameValue };
});
