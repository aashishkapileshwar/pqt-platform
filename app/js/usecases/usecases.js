/* Use cases (application layer): what a user can do, written once and called by the screens.
   A use case checks permission, runs the core rules and saves through the repository port.
   It never builds HTML or reads the page. Ports are plugged in by ui/app.js (the composition root):
     Ports.repo   list(collection) / put(collection, doc) / remove(collection, id)   (adapters/store.js)
     Ports.actor  () => the signed-in user, or null
     Ports.can    (permission) => boolean
     Ports.now    () => ISO time */
const Ports = { repo:null, actor:() => null, can:() => false, now:() => new Date().toISOString() };

class UseCaseError extends Error { constructor(code, message, details) { super(message); this.code = code; this.details = details; } }
const requirePerm = p => { if (!Ports.can(p)) throw new UseCaseError("forbidden", "Your role can't do this."); };

const UC = {
  /* ── Configuration (administrator) ── */
  settings() { return currentSettings(Ports.repo.list("config_versions"), DEFAULT_SETTINGS); },
  settingsHistory() { return Ports.repo.list("config_versions").slice().sort((a, b) => b.version - a.version); },
  previewSettings(draft) {
    const cur = this.settings();
    return { errors:validateSettings(draft, { actorId:Ports.actor()?.id }),
      changes:diffSettings(cur, draft, { tenderLabel:k => TENDERS.find(t => t.k === k)?.label || k, roleLabel:r => ROLE_LABEL[r] || r }) };
  },
  async saveSettings(draft, note) {
    requirePerm("admin.config");
    const cur = this.settings(), { errors, changes } = this.previewSettings(draft);
    if (errors.length) throw new UseCaseError("invalid", "Some settings need fixing.", errors);
    const doc = newVersion(cur, draft, { note, actor:Ports.actor(), at:Ports.now(), changes });
    await Ports.repo.put("config_versions", doc);
    return doc;
  },

  /* ── Staff: EOS report and receipts. A submitted day is final (core/audit.js). ── */
  dayLocked(site, date) { return dayLocked(Ports.repo.list("eos_reports"), site, date); },
  async saveEosReport(doc) {
    requirePerm("eos.submit");
    assertCanSaveEos(Ports.repo.list("eos_reports"), doc);
    await Ports.repo.put("eos_reports", JSON.parse(JSON.stringify(doc)));
    return doc;
  },
  async saveReceipt(doc) {
    requirePerm("eos.capture");
    assertCanSaveReceipt(Ports.repo.list("eos_reports"), Ports.repo.list("receipts"), doc);
    await Ports.repo.put("receipts", doc);
    return doc;
  },

  /* ── Owner review of a flagged EOS report ── */
  async setReview(reportId, to, note) {
    requirePerm("recon.review");
    const r = Ports.repo.list("eos_reports").find(x => x.id === reportId);
    if (!r) throw new UseCaseError("not_found", "That report no longer exists.");
    const doc = applyReview(mutable(r), to, note, Ports.actor(), Ports.now());
    await Ports.repo.put("eos_reports", doc);
    return doc;
  },

  /* ── Bank reconciliation ── */
  bankLines(siteCode) {
    const out = [], seen = new Set();
    Ports.repo.list("bank_statements").filter(s => s.site === siteCode)
      .forEach(s => (s.lines || []).forEach(l => { if (!seen.has(l.k)) { seen.add(l.k); out.push({ ...l, statement:s.id }); } }));
    return out.sort((a, b) => a.date.localeCompare(b.date));
  },
  reconcileBank(siteCode, latestReports) {
    const s = this.settings();
    const expected = expectedSettlements(latestReports.filter(r => r.site === siteCode), siteCode, SITES[siteCode], TENDERS);
    return { site:siteCode, ...matchSettlements({ expected, lines:this.bankLines(siteCode), tenders:TENDERS,
      band:varianceBand(s.bank.varianceMin, s.bank.variancePct), notes:Ports.repo.list("bank_notes").filter(n => n.site === siteCode) }) };
  },
  async importStatement({ site, fileName, sha, synthetic, columns, lines, counts }) {
    requirePerm("bank.upload");
    const fresh = lines.filter(l => !l.dup);
    if (!fresh.length) return null;
    const now = Ports.now(), who = Ports.actor();
    const doc = { id:newId("BST", site, now.slice(0, 10)), site, account:SITES[site].bank.account, file_name:fileName, sha256:sha || null, synthetic:!!synthetic,
      uploaded_at:now, uploaded_by:who.id, uploaded_by_name:who.name, period_from:counts.from, period_to:counts.to, columns, counts,
      lines:fresh.map(l => ({ k:l.k, date:l.date, desc:l.desc, amount:l.amount, balance:l.balance, tender:l.tender })) };
    await Ports.repo.put("bank_statements", doc);
    return doc;
  },
  async explainBankItem(id, key, site, note) {
    requirePerm("bank.upload");
    const text = String(note || "").trim();
    if (!text) throw new UseCaseError("note_required", "Add a note to explain this item.");
    const who = Ports.actor();
    const doc = { id, key, site, status:"EXPLAINED", note:text, by:who.id, by_name:who.name, at:Ports.now() };
    await Ports.repo.put("bank_notes", doc);
    return doc;
  },

  /* ── Reading accuracy (administrator) ── */
  readingAccuracy() { requirePerm("admin.accuracy"); return readingAccuracy(Ports.repo.list("receipts")); }
};
