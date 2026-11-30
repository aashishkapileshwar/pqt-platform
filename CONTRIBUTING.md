# Working on this repo together

Two people work on this app, each with Claude. The goal is to stop either person overwriting the other's work.

## The workflow
1. **Get the latest:** `git pull` (or **Fetch origin** → **Pull** in GitHub Desktop) before you start.
2. **Branch per change:** `git switch -c feature/bank-xlsx`. Never commit straight to `main`.
3. **Keep a change small:** one feature or fix per branch.
4. **Check it locally:** `python3 tools/serve.py`, then test at phone width (375px) and desktop width.
5. **Run the public check:** `python3 tools/check_public.py`. It must pass.
6. **Push and open a pull request.** The other person reviews it and merges. GitHub Pages updates about a minute after the merge.
7. **Conflicts:** if both of you changed the same lines, GitHub asks you to resolve them. Pull `main` into your branch, fix the lines, test again, then push.

`main` is what the live link shows, so keep it working.

## Where things live
Each area of the app is its own file, so two people can work in parallel without touching the same file.

| File | Area | Notes |
|---|---|---|
| `app/js/config.js` | Sites, demo accounts, roles, permissions, routes, review statuses, bank tenders and settlement windows | Most business rules start here |
| `app/js/util.js` | Small helpers, icons, logo, `ACT` and `CHANGE` registries | Shared: change with care |
| `app/js/store.js` | State, storage (shared database or this browser), capabilities | Add a collection in `COLLECTIONS` |
| `app/js/shell.js` | Sign-in, layout, navigation, account menu, theme, settings, routing (`render()`) | |
| `app/js/capture.js` | Staff: Today and receipt capture, AI reading, sensitive-detail filter | |
| `app/js/eos.js` | Staff: EOS report form, comparison rules (`compareEos`), Level 1 flags, submit | |
| `app/js/owner.js` | Owner: Overview, Reports (list and calendar), report detail, review workflow | |
| `app/js/bank.js` | Owner: bank CSV reading, column check, matching (`bankRecon`), Bank page | |
| `app/js/analytics.js` | Owner: Reports and analytics, charts, CSV export | |
| `app/js/demo.js` | Synthetic November history and sample bank statements (one seeded generator) | |
| `app/js/app.js` | Staff actions, event wiring, start-up | Loaded last |
| `app/css/app.css` | All styles. Brand colours are tokens at the top, for both light and dark themes | |

The files load as plain scripts in the order listed in `app/index.html`, and they share globals. A new module goes before `app.js`.

## Conventions
- **Buttons** use `data-act="name"`. Add the handler in your module with `ACT.name = (el, ev) => { … }`.
- **Selects and inputs** use `data-change="name"`, handled by `CHANGE.name = el => { … }`.
- **Views** return an HTML string. Escape every value with `esc()`: names, descriptions and CSV text are untrusted.
- **Permissions:** a new page needs a route in `ROUTES`, a permission in `PERMS`, and a place in `NAV`.
- **Saving data:** use `Store.put(collection, doc)`, never write to `localStorage` directly. Copy database rows with `mutable()` before changing them.
- **Writing style:** plain Australian English, AUD, litres, dd/mm/yy dates, sentence case. Label anything proposed or synthetic.
- **Numbers:** never treat missing data as zero. A blank is "not provided".

## What must never go in this repo
This repo is **public**.
- **No real personal or business details:** no ABN or ACN, addresses, phone numbers, emails, card or account numbers, or staff names. Use synthetic data and example.com emails.
- **No internal notes:** no client meeting notes, BRDs, pricing, or the names of people on the project.
- **No secrets:** no API keys, tokens or passwords.

`tools/check_public.py` catches the common cases. It does not replace looking.

## Using Claude on this repo
Open the repo folder in Claude Code (desktop app or CLI). It reads [CLAUDE.md](CLAUDE.md) first, so both of you get the same rules. Ask it to work on a branch and to run the check before committing.
