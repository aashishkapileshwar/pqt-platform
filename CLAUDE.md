# Instructions for Claude sessions on this repo

This is a public repo for the Pearl Energy End of Shift reconciliation proof of concept (PQT). Two people work on it, each with their own Claude session. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the module map and conventions.

## Rules
- **Branches:** work on a branch, never on `main`. Commit only when asked, then suggest a pull request.
- **Public repo:** never add real names, ABN or ACN, addresses, phone numbers, emails, card or account numbers, internal meeting notes, or secrets. Demo accounts use example.com. Run `python3 tools/check_public.py` before any commit.
- **One area per change:** keep changes inside the module that owns the area. Changes to the shared files (`config.js`, `util.js`, `store.js`, `shell.js`, `app.css` tokens) should be small and called out in the pull request, because the other person depends on them.
- **No build step:** plain classic scripts sharing globals, loaded in the order in `app/index.html`. No frameworks or bundlers unless both people agree.
- **The app is read only:** it never writes to the POS (Idealpos), the forecourt controller, the bank or Xero. It informs; the owner decides.
- **Reconciliation rules:**
  - Missing data is not zero.
  - A bank or receipt match is a rule, not AI.
  - Every flag shows the entered figure, the source figure and the difference.
  - Tolerances and settlement windows are placeholders until the business owner signs them off. Label them "proposed".
- **Data:** synthetic records carry `synthetic: true` and show a Synthetic pill.
- **Writing:** plain Australian English, AUD, litres, dd/mm/yy, sentence case.
- **Testing:**
  - Run `python3 tools/serve.py` and test at 375px and at desktop width, in light and dark themes.
  - Walk the demo in README.md.
  - Check the browser console for errors.
- **Two hosts, one code base:** the same code runs on GitHub Pages (data in each browser) and as a Claude artifact (shared database, AI reading and photo storage through `window.claude.use(...)`). Keep both paths working; every capability may be `null`.
