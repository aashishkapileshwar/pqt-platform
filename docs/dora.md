# DORA: how this repo delivers and measures change

We use the **DORA** framework (DevOps Research and Assessment): four delivery metrics, plus the engineering practices the research links to better results. Note: this is DevOps DORA, not the EU Digital Operational Resilience Act, which applies to EU financial entities.

## The four metrics
| Metric | What it measures here | Where it comes from |
|---|---|---|
| **Deployment frequency** | How often a change reaches `main`. Every push to `main` publishes the site. | `git log` of `main`; GitHub deployments to `github-pages` |
| **Lead time for changes** | First commit of a pull request → merged and deployed | `git log` |
| **Change failure rate** | Share of deployments that needed a revert or a hotfix | Reverts and `hotfix/...` branches |
| **Time to restore** | Broken deployment → the revert or hotfix that fixed it; incident issue opened → closed | `git log`; issues labelled `incident` |

Get them any time:
```bash
python3 tools/dora_metrics.py --days 30
```
Add `--gh` (with the GitHub CLI signed in) to include incident issues. The **DORA metrics** workflow runs every Monday at 9 am (Melbourne) and posts the report on its run page (Actions → DORA metrics). You can also run it from there.

Targets for this team: deploy at least weekly, lead time under a day, change failure rate under 10%, restore within a day. The script shows rough bands from the DORA research; check the latest State of DevOps report before quoting them.

## Conventions that make the numbers true
- **Small pull requests**, one feature or fix each, merged within a day or two.
- **A broken release** gets an issue from the **Incident** template (label `incident`). Fix it with GitHub's **Revert** button on the pull request, or a branch named `hotfix/...`. Close the issue when the site works again.
- **Don't push straight to `main`.** Everything goes through a pull request so CI runs first.

## Practices (DORA capabilities) and where they are
| Capability | In this repo |
|---|---|
| Version control for everything | Code, tests, workflows, docs and decisions (`docs/adr/`) are in git |
| Trunk-based development | Short-lived branches off `main`; `main` is always releasable |
| Continuous integration | `.github/workflows/ci.yml`: public-content check, JavaScript syntax, unit tests on every pull request |
| Test automation | `tests/core.spec.js`: business rules (till, bank CSV, matching, review, settings, accuracy), app shell, architecture rule |
| Deployment automation | `.github/workflows/deploy.yml`: test, stamp the build, publish to Pages |
| Loosely coupled architecture | Clean architecture layers; one file per area so two people rarely touch the same file (`docs/architecture.md`) |
| Shift left on security | `tools/check_public.py` blocks names, ABN, addresses, emails, card numbers and keys before they reach the public repo |
| Monitoring and observability | Build number in Settings and About; DORA report weekly. Error reporting from users' devices is not built yet |
| Fast rollback | Revert the pull request: the deploy runs again in about two minutes. Installed phones pick up the new version on their next online start |
| Working in small batches | Pull request template asks for one change |

## One-time GitHub setup
1. **Pages from Actions:** Settings → Pages → Build and deployment → Source: **GitHub Actions**. (Until then the Deploy workflow fails at the last step; the old "Deploy from a branch" setting keeps working.)
2. **Protect `main`:** Settings → Branches → Add branch ruleset for `main`: require a pull request and require the **CI / checks** status check to pass.
3. **Incident label:** Issues → Labels → New label `incident` (the template uses it).

## Not measured yet
- Errors on users' devices (needs a monitoring service; nothing is sent anywhere today).
- Reliability (uptime) of the live site. GitHub Pages has no built-in report.
