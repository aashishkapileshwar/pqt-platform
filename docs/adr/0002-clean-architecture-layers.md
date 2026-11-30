# 0002 · Clean architecture layers with pure, tested core rules
**Date:** 30/11/26 · **Status:** Accepted

**Context.** Reconciliation rules (till variance, bank matching, review workflow, thresholds) are what the business signs off. In v0.5 they were mixed with screen code, so they couldn't be tested on their own and would have to be rewritten for a production back end.

**Decision.** Four layers: `core/` (pure rules), `usecases/` (what users can do, through ports), `adapters/` (storage, Claude capabilities, installed app), `ui/` (screens). Code depends only on layers further in. Core files work in the browser and in Node, and CI tests them.

**Consequences.** Rules can be checked against BRD examples without a browser. A future AWS back end reuses `core/` and `usecases/`. Some screen code still reads state directly; it's listed in `docs/architecture.md` to tidy over time.
