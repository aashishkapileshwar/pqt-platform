/* Core: End of Shift till rules (BRD V2.0 Part I).
   TOTAL = all payment rows + paid out + safe drop − paid in, per POS column. Variance = TOTAL − total sale.
   A blank is "not provided", never $0. */
(function (root, factory) {
  const P = typeof module === "object" && module.exports ? require("./primitives.js") : root;
  const api = factory(P);
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function (P) {
  const { isNum, round2, sumOrNull } = P;

  // site: { columns:[...], payments:[...] }; entry: { pay:{ [payment]:{ [column]:number } }, sales:{ total, fuel, shop, litres }, drive_off:{ [column]:number } }
  function tillTotals(site, entry) {
    const out = { rowTotals:{}, colTotals:{}, grand:null, variance:null, driveTotal:null, blanks:[], blankPay:0 };
    const pay = entry.pay || {}, sales = entry.sales || {};
    site.payments.forEach(p => { out.rowTotals[p] = sumOrNull(site.columns.map(c => pay[p]?.[c])); });
    site.columns.forEach(c => {
      out.colTotals[c] = sumOrNull(site.payments.map(p => isNum(pay[p]?.[c]) ? (p === "Paid In" ? -pay[p][c] : pay[p][c]) : null));
    });
    out.grand = sumOrNull(site.columns.map(c => out.colTotals[c]));
    out.driveTotal = sumOrNull(site.columns.map(c => entry.drive_off?.[c]));
    if (isNum(out.grand) && isNum(sales.total)) out.variance = round2(out.grand - sales.total);
    ["total", "fuel", "shop", "litres"].forEach(k => { if (!isNum(sales[k])) out.blanks.push(k === "litres" ? "Total litres" : `${k[0].toUpperCase() + k.slice(1)} sale`); });
    site.payments.forEach(p => site.columns.forEach(c => { if (!isNum(pay[p]?.[c])) { out.blanks.push(`${p} · ${c}`); out.blankPay++; } }));
    return out;
  }

  // ok: inside the tolerance; warn: up to four times it; bad: beyond. null when the variance can't be worked out.
  function tillBand(variance, tolerance) {
    if (!isNum(variance)) return null;
    const a = Math.abs(variance);
    return a <= tolerance ? "ok" : a <= tolerance * 4 ? "warn" : "bad";
  }
  const withinTolerance = (variance, tolerance) => isNum(variance) && Math.abs(variance) <= tolerance;

  return { tillTotals, tillBand, withinTolerance };
});
