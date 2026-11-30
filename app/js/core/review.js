/* Core: the owner's review workflow for flagged EOS reports (BRD: Open → Investigating → Resolved → Approved, with reopen).
   Every change needs a note and is kept in the history. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof self !== "undefined" ? self : globalThis, function () {
  const REVIEW = {
    OPEN:{ label:"Open", tone:"bad", next:["INVESTIGATING", "RESOLVED"] },
    INVESTIGATING:{ label:"Investigating", tone:"warn", next:["RESOLVED", "OPEN"] },
    RESOLVED:{ label:"Resolved", tone:"accent", next:["APPROVED", "OPEN"] },
    APPROVED:{ label:"Approved", tone:"ok", next:["OPEN"] }
  };

  // Flagged reports start Open; reports with no flags need no review. The v0.3 "Mark as reviewed" counts as Approved.
  function reviewStatus(report) {
    if (report.review?.status) return report.review.status;
    if (report.owner_review) return "APPROVED";
    return report.status === "FLAGGED" ? "OPEN" : null;
  }
  const needsReview = r => r.status === "FLAGGED" && ["OPEN", "INVESTIGATING"].includes(reviewStatus(r));
  // A report with no flags can only be approved
  const allowedNext = report => { const cur = reviewStatus(report); return cur ? REVIEW[cur].next : ["APPROVED"]; };

  class ReviewError extends Error { constructor(code, message) { super(message); this.code = code; } }

  // Returns the changed report (a new object); throws ReviewError when the move isn't allowed
  function applyReview(report, to, note, actor, at) {
    const from = reviewStatus(report);
    if (!REVIEW[to]) throw new ReviewError("bad_status", `Unknown status ${to}`);
    if (!allowedNext(report).includes(to)) throw new ReviewError("not_allowed", `A report can't move from ${from ? REVIEW[from].label : "no flags"} to ${REVIEW[to].label}.`);
    const text = String(note || "").trim();
    if (!text) throw new ReviewError("note_required", "Add a note to change the status.");
    if (!actor?.id) throw new ReviewError("no_actor", "Who made the change is required.");
    const entry = { from, to, note:text, by:actor.id, by_name:actor.name || "", at };
    const out = { ...report, review:{ status:to, history:[...(report.review?.history || []), entry] }, updated_at:at };
    if (to === "APPROVED") out.owner_review = { by:actor.id, at, note:text };
    return out;
  }

  return { REVIEW, reviewStatus, needsReview, allowedNext, applyReview, ReviewError };
});
