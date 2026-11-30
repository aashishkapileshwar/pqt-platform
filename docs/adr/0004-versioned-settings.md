# 0004 · Settings as versioned data with a change log
**Date:** 30/11/26 · **Status:** Accepted

**Context.** Thresholds such as the till tolerance decide what is flagged to the owner. In a loss-control tool, quietly loosening one is itself a risk. Values are still proposals awaiting the business owner's sign-off.

**Decision.** An administrator role edits sites, rules and users. Every save is validated, needs a note, and becomes a new version listing each change. The owner can read the change log but not change settings; the administrator can't see shift or bank figures. Users are suspended, not deleted. Each submitted report records the settings version its check used. Clearing demo data keeps the log.

**Consequences.** Every threshold in use can be traced to who set it and why. Site templates (POS columns, grades, payment rows) stay in code until there's a safe way to change them without breaking past reports. Owner sign-off of a version is a possible next step.
