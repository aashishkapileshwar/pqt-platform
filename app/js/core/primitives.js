/* Core (domain layer): small pure helpers shared by the business rules.
   Core files never touch the page, storage or the network, so they run in the browser and in Node tests.
   In the browser each core file adds its functions to the global scope; in Node it exports them. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function () {
  const isNum = v => typeof v === "number" && Number.isFinite(v);
  const round2 = v => Math.round(v * 100) / 100;
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000);
  // A number typed or read from a receipt: "$1,234.50", "(12.40)" and "−5" are all understood; anything else is null, never 0
  function parseNum(s) {
    if (s === null || s === undefined) return null;
    if (typeof s === "number") return Number.isFinite(s) ? s : null;
    let t = String(s).trim(); if (!t) return null;
    const neg = /^\(.*\)$/.test(t) || /^[-−]/.test(t);
    t = t.replace(/[()$,\s−-]/g, "");
    if (!/^\d*\.?\d+$/.test(t)) return null;
    const v = parseFloat(t); return neg ? -v : v;
  }
  const sumOrNull = arr => { const v = arr.filter(isNum); return v.length ? round2(v.reduce((a, b) => a + b, 0)) : null; };
  return { isNum, round2, addDays, daysBetween, parseNum, sumOrNull };
});
