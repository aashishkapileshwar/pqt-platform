# Working on this repo together

Two people work on this app, each with Claude. The goal is to stop either person overwriting the other's work.

## The workflow
1. **Get the latest:** `git pull` (or **Fetch origin** → **Pull** in GitHub Desktop) before you start.
2. **Branch per change:** `git switch -c feature/bank-xlsx`. Never commit straight to `main`.
3. **Keep a change small:** one feature or fix per branch.
4. **Check it locally:** `python3 tools/serve.py`, then test at phone width (375px) and desktop width. Run the tests: open http://localhost:8770/tests/ (or `node tests/run-node.js`).
5. **Run the public check:** `python3 tools/check_public.py`. It must pass.
6. **Push and open a pull request.** CI runs the checks and tests. The other person reviews it and merges. The Deploy workflow publishes the site about two minutes after the merge.
7. **Conflicts:** if both of you changed the same lines, GitHub asks you to resolve them. Pull `main` into your branch, fix the lines, test again, then push.
8. **If a release breaks the live site:** open an issue with the **Incident** template, then use **Revert** on the pull request or fix it on a `hotfix/...` branch. This keeps the DORA metrics honest (see [docs/dora.md](docs/dora.md)).

`main` is what the live link shows, so keep it working.

## Where things live
The code follows clean architecture (see [docs/architecture.md](docs/architecture.md)): business rules in the middle, screens and storage outside. Each area is its own file, so two people can work in parallel without touching the same file.

| File | Layer | Area |
|---|---|---|
| `app/js/core/primitives.js` | Core | Numbers, dates, "blank is not zero" |
| `app/js/core/eos-rules.js` | Core | Till TOTAL, variance, tolerance bands |
| `app/js/core/bank-csv.js` | Core | Reading CSV statements: columns, dates, amounts, tenders, duplicate keys |
| `app/js/core/bank-match.js` | Core | Expected settlements and the matching passes |
| `app/js/core/review.js` | Core | Owner review workflow (Open → Investigating → Resolved → Approved) |
| `app/js/core/settings.js` | Core | Default settings, validation, change list, versions |
| `app/js/core/accuracy.js` | Core | How often staff corrected AI-read figures |
| `app/js/core/audit.js` | Core | Submitted days are final (locks); change history of EOS figures and receipt corrections |
| `app/js/config.js` | Configuration | Site templates, demo accounts, roles, permissions, routes, default thresholds. Shared: change with care |
| `app/js/usecases/usecases.js` | Use cases | Save settings, change review status, import a statement, reconcile the bank, explain an item |
| `app/js/adapters/store.js` | Adapter | State, storage (shared database or this browser), Claude capabilities. Add a collection in `COLLECTIONS` |
| `app/js/adapters/pwa.js` | Adapter | Install prompt, offline banner, update prompt, build number |
| `app/js/ui/util.js` | UI | Small page helpers, icons, logo, `ACT` and `CHANGE` registries. Shared |
| `app/js/ui/shell.js` | UI | Sign-in, layout, navigation, account menu, theme, settings, routing (`render()`). Shared |
| `app/js/ui/capture.js` | UI | Staff: Today and receipt capture, AI reading, sensitive-detail filter |
| `app/js/ui/eos.js` | UI | Staff: EOS report form, comparison with receipts (`compareEos`), submit |
| `app/js/ui/owner.js` | UI | Owner: Overview, Reports (list and calendar), report detail, review |
| `app/js/ui/bank.js` | UI | Owner: bank upload, column check, Bank page |
| `app/js/ui/analytics.js` | UI | Owner: charts and CSV export |
| `app/js/ui/admin.js` | UI | Administrator: Sites, Rules, Users, Reading accuracy; Change log |
| `app/js/ui/demo.js` | UI | Synthetic November history and sample bank statements |
| `app/js/ui/app.js` | UI | Composition root (plugs the store into the use-case ports), event wiring, start-up. Loaded last |
| `app/css/app.css` | UI | All styles. Brand colours are tokens at the top, for both light and dark themes |
| `app/index.html` | Website | The website page (owners, administrators; staff can use it too) |
| `mobile/index.html`, `mobile/sw.js`, `mobile/manifest.webmanifest` | Phone app | The staff app page (sets `data-surface="mobile"`), offline cache list and app details. A new script goes in **both** `index.html` files and in `SHELL` in `mobile/sw.js` (tests check) |
| `tests/core.spec.js` | Tests | Rule tests, run in Node and in the browser |

The files load as plain scripts in the order in `app/index.html` (inner layers first), and they share globals.

### Where a change goes
- **A new or changed business rule** (a tolerance, a matching pass, a status): `core/`, with a test in `tests/core.spec.js`. No page code there.
- **Something a user does that saves data:** a function on `UC` in `usecases/usecases.js` that checks permission, calls core and saves through `Ports.repo`.
- **A screen:** `ui/`. Screens call `UC` and core functions; they don't hold rules.
- **A new kind of storage or service:** `adapters/`.

## Conventions
- **Buttons** use `data-act="name"`. Add the handler in your module with `ACT.name = (el, ev) => { … }`.
- **Selects and inputs** use `data-change="name"`, handled by `CHANGE.name = el => { … }`.
- **Views** return an HTML string. Escape every value with `esc()`: names, descriptions and CSV text are untrusted.
- **Permissions:** a new page needs a route in `ROUTES`, a permission in `PERMS`, and a place in `NAV`.
- **Saving data:** add a use case and save through `Ports.repo` (which is `Store`); never write to `localStorage` directly. Copy database rows with `mutable()` before changing them.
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
