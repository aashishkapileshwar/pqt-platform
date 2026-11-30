# Instructions for Claude sessions on this repo

This is a public repo for the Pearl Energy End of Shift reconciliation proof of concept (PQT). Two people work on it, each with their own Claude session. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the module map and conventions.

## Rules
- **Branches:** work on a branch, never on `main`. Commit only when asked, then suggest a pull request.
- **Public repo:** never add real names, ABN or ACN, addresses, phone numbers, emails, card or account numbers, internal meeting notes, or secrets. Demo accounts use example.com. Run `python3 tools/check_public.py` before any commit.
- **One area per change:** keep changes inside the module that owns the area. Changes to the shared files (`config.js`, `util.js`, `store.js`, `shell.js`, `app.css` tokens) should be small and called out in the pull request, because the other person depends on them.
- **Clean architecture:** business rules go in `app/js/core/` (pure: no page, storage or network) with a test in `tests/core.spec.js`. Actions that save data go through `UC` in `app/js/usecases/`. Screens in `app/js/ui/` call those; they don't hold rules. See `docs/architecture.md`.
- **Two front ends, one code base:** the website (`app/index.html`, owners and administrators) and the staff phone app (`mobile/index.html`, staff only, installable). Both load the same scripts from `app/js/`; `SURFACE` in `config.js` says which is running. A new script goes in both `index.html` files and in `SHELL` in `mobile/sw.js` (tests check). Test changes in both.
- **Delivery (DORA):** small pull requests; CI must pass; fix broken releases with a revert or a `hotfix/...` branch and an `incident` issue. See `docs/dora.md`.
- **No build step:** plain classic scripts sharing globals, loaded in the order in `app/index.html`. No frameworks or bundlers unless both people agree.
- **The app is read only:** it never writes to the POS (Idealpos), the forecourt controller, the bank or Xero. It informs; the owner decides.
- **Submitted is final:** staff can't amend a submitted EOS report or change that day's receipts; every change staff make before submitting is recorded (`core/audit.js`). Don't add an amend path for staff; corrections go through the owner's review.
- **Reconciliation rules:**
  - Missing data is not zero.
  - A bank or receipt match is a rule, not AI.
  - Every flag shows the entered figure, the source figure and the difference.
  - Tolerances and settlement windows are placeholders until the business owner signs them off. Label them "proposed".
- **Data:** synthetic records carry `synthetic: true` and show a Synthetic pill.
- **Writing:** plain Australian English, AUD, litres, dd/mm/yy, sentence case.
- **Testing:**
  - Run the rule tests: `node tests/run-node.js`, or open `/tests/` through `python3 tools/serve.py`.
  - Run `python3 tools/serve.py` and test at 375px and at desktop width, in light and dark themes, for staff, owner and administrator.
  - Walk the demo in README.md.
  - Check the browser console for errors.
- **Two hosts, one code base:** the same code runs on GitHub Pages (data in each browser) and as a Claude artifact (shared database, AI reading and photo storage through `window.claude.use(...)`). Keep both paths working; every capability may be `null`.
