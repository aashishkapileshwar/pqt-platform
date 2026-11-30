# 0007 · Submitted reports are final; staff changes are recorded
**Date:** 30/11/26 · **Status:** Accepted

**Context.** Staff could amend a submitted EOS report, which created a new revision and cleared the owner's review. In a loss-control tool, letting staff change figures after submitting (or after seeing what the receipts say) can hide discrepancies. Receipt figures could also be added to a day after its report was in.

**Decision.** Once a day's report is submitted it can't be changed or replaced by staff, and that day's receipts can't be added or edited. Before submitting, every change to a figure already entered is recorded with who, when, old and new value, and whether it came after the check against the receipts. Receipt corrections from the AI reading are recorded at confirmation. The owner sees all of it on the report's History tab. The rules live in `core/audit.js` and are enforced in the use cases.

**Consequences.** A genuine mistake found after submitting is handled by the business owner in the review (with a note), not by staff editing. Reports submitted before v0.8 have no history. A return-to-staff step (owner reopens a report, with the reason recorded) could be added later if the business wants it. Production needs an append-only audit store.
