# 0005 · Deploy from GitHub Actions and measure DORA metrics
**Date:** 30/11/26 · **Status:** Accepted

**Context.** "Deploy from a branch" publishes whatever lands on `main`, tested or not, and leaves no deployment record to measure.

**Decision.** `.github/workflows/deploy.yml` runs the tests, stamps the build (commit and time, shown in Settings), and publishes to Pages. CI runs on every pull request. `tools/dora_metrics.py` and a weekly workflow report the four DORA metrics. Broken releases are fixed by revert or a `hotfix/...` branch and tracked with an `incident` issue.

**Consequences.** A failing test stops a release. Needs a one-time switch of the Pages source to GitHub Actions. See `docs/dora.md`.
