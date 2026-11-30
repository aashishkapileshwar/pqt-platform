/* Core: how often staff had to correct the figures the AI read from a receipt (OCR accuracy review).
   A field counts as read when the AI gave a value; it counts as corrected when staff confirmed a different value. */
(function (root, factory) {
  const P = typeof module === "object" && module.exports ? require("./primitives.js") : root;
  const api = factory(P);
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function (P) {
  const { parseNum, isNum } = P;
  const SKIP = new Set(["fuel_grades"]); // nested lists are checked through the litres totals

  const same = (a, b) => {
    const x = parseNum(a), y = parseNum(b);
    if (isNum(x) && isNum(y)) return Math.abs(x - y) < 0.005;
    return String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
  };

  // receipts: [{ id, document_type, status, extraction:{ result:{ key_fields } }, key_fields_confirmed }]
  function readingAccuracy(receipts) {
    const byType = {}, byField = {}, corrections = [];
    let read = 0, corrected = 0, docs = 0;
    receipts.forEach(r => {
      const ai = r.extraction?.result?.key_fields, ok = r.key_fields_confirmed;
      if (!ai || !ok || r.status !== "CONFIRMED") return;
      docs++;
      const t = r.document_type || r.doc_type_selected || "OTHER";
      byType[t] = byType[t] || { docs:0, read:0, corrected:0 }; byType[t].docs++;
      Object.keys(ai).forEach(f => {
        if (SKIP.has(f) || ai[f] === null || ai[f] === undefined || ai[f] === "") return;
        read++; byType[t].read++;
        byField[f] = byField[f] || { read:0, corrected:0 }; byField[f].read++;
        if (!same(ai[f], ok[f])) {
          corrected++; byType[t].corrected++; byField[f].corrected++;
          corrections.push({ receipt:r.id, type:t, site:r.site, date:r.business_date, field:f, read:ai[f], confirmed:ok[f] ?? null, synthetic:!!r.synthetic });
        }
      });
    });
    const rate = (c, n) => n ? Math.round((1 - c / n) * 1000) / 10 : null;
    return { docs, read, corrected, accuracy:rate(corrected, read),
      byType:Object.entries(byType).map(([type, v]) => ({ type, ...v, accuracy:rate(v.corrected, v.read) })),
      byField:Object.entries(byField).map(([field, v]) => ({ field, ...v, accuracy:rate(v.corrected, v.read) })).sort((a, b) => b.corrected - a.corrected || a.field.localeCompare(b.field)),
      corrections };
  }

  return { readingAccuracy };
});
