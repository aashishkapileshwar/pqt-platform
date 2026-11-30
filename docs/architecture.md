# Architecture (v0.7)

One system for three roles (site staff, business owner, administrator) with **two front ends** over the same code: a website for owners and administrators (`app/`) and an installable phone app for staff (`mobile/`). It's plain HTML, CSS and JavaScript with no build step. Decisions are recorded in [docs/adr/](adr/).

## Clean architecture: four layers
Code is split by how likely it is to change. The dependency rule: **code depends only on layers further in**. Business rules know nothing about screens, storage or Claude.

```mermaid
flowchart LR
  subgraph UI["ui/ (screens)"]
    S[shell, capture, eos, owner, bank, analytics, admin, demo]
    A[app.js: composition root]
  end
  subgraph AD["adapters/"]
    ST[store.js: database or this browser]
    PW[pwa.js: install, offline, updates]
  end
  subgraph UC["usecases/"]
    U[usecases.js: UC.saveSettings, UC.setReview, UC.reconcileBank, ...]
  end
  subgraph CO["core/ (business rules, pure)"]
    C[eos-rules, bank-csv, bank-match, review, settings, accuracy]
  end
  S --> U --> C
  S --> C
  A -->|plugs Store into Ports| U
  ST -.implements repo port.-> U
```

| Layer | Folder | What it holds | May use |
|---|---|---|---|
| Core (entities and rules) | `app/js/core/` | Till variance, bank CSV reading, bank matching, review workflow, settings validation and change log, reading accuracy | `core/primitives.js` only |
| Use cases | `app/js/usecases/` | What a user can do: check permission, run the rules, save through the repository port | core, `config.js` |
| Adapters | `app/js/adapters/` | Storage (Claude shared database or this browser), Claude capabilities, the installed-app service worker | browser APIs |
| UI | `app/js/ui/` | Screens and event handlers; `app.js` wires adapters into the ports and starts the app | everything above |
| Configuration | `app/js/config.js` | Site templates, demo accounts, roles, permissions, routes, default thresholds | core |

### How it's enforced
- **Core is pure.** No `document`, `window`, `localStorage`, `fetch`, `Store` or `state`. A test in `tests/run-node.js` fails the build if a core file uses them.
- **Core runs in Node.** Each core file exports its functions in Node and adds them to the page in the browser, so the same rules are unit tested in CI (`node tests/run-node.js`) and in a browser (`/tests/`).
- **Ports.** Use cases talk to storage through `Ports.repo` (`list`, `put`, `remove`), and to the session through `Ports.actor` and `Ports.can`. `ui/app.js` plugs in `Store`. A real back end later (for example an API on AWS Sydney) replaces the adapter, not the rules.
- **The store doesn't draw.** `adapters/store.js` reports events (`ready`, `data`, `full`) through `Store.listener`; the UI decides what to redraw.

### What's still mixed
Honest list, to tidy in later pull requests:
- The staff check `compareEos` (in `ui/eos.js`) still reads receipts from page state. It should move to `core/` with receipts passed in.
- Many screens still read `state` arrays directly for display. Writes for settings, reviews, bank statements, receipts and EOS reports go through use cases.
- Classic scripts share globals. That keeps the no-build rule but relies on load order (`app/index.html`).

## Roles and separation of duties
| Role | Sees | Can't |
|---|---|---|
| Site staff | Today, Capture, EOS report for their sites | See other sites, owner or admin pages |
| Business owner | Overview, Reports, Bank, Analytics, Change log | Change thresholds or users |
| Administrator | Sites, Rules, Users, Reading accuracy, Change log | See shift money or bank figures |

The owner can see every configuration change, so a loosened tolerance can't go unnoticed. Users are suspended, never deleted, so past actions stay traceable. An administrator can't remove their own access.

## Submitted means final, and changes are kept
- Staff can't amend a submitted EOS report, submit a second one for the same day, or add or change that day's receipts. The rules are in `core/audit.js` and enforced in the use cases (`UC.saveEosReport`, `UC.saveReceipt`), not only by hiding buttons.
- While the report is a draft, every figure staff change after first typing it is recorded: who, when, old and new value, and whether it was before or after the check against the receipts. Checks, demo entry, draft saves and the submission are recorded too.
- For receipts: capture, AI reading, each figure staff changed from the AI reading, and confirmation. Confirmed receipts can't be changed.
- The owner sees it on each report's **History** tab, with a note on the Shift check tab when figures were changed after the check.
- Limit: in this demo the history is stored with the record, in the browser or the Claude database. A production back end should write it to an append-only store that staff can't reach.

## Configuration as versioned data
Thresholds (till tolerance per site, bank variance band, settlement windows), site names, bank account labels and users are **settings**, stored as versions in the `config_versions` collection. Each save:
1. is validated (`core/settings.js`: ranges, no account numbers, unique emails, at least one admin and one owner),
2. lists every change (from → to),
3. needs a note saying why,
4. becomes version N+1, which the change log shows to the administrator and the owner.

Each submitted EOS report records the `settings_version` and `till_tolerance` its check used. POS columns, grades and payment rows are templates from the paper EOS reports and stay in code.

## Two front ends
| | Website `app/` | Staff phone app `mobile/` |
|---|---|---|
| Who | Owners and administrators (staff can use it from a back-office computer) | Site staff only |
| Layout | Sidebar on desktop, icon rail on tablet, bottom tabs on a phone | Phone layout at every width: bottom tabs, one column |
| Install | Not installable | Installable (manifest, icons, shortcuts to Capture and EOS report) |
| Offline | Offline banner only | Opens with no signal (service worker, network first) |
| Sign-in | All demo accounts | Staff accounts; an owner or admin is pointed to the website |

Both pages load the same scripts from `app/js/` in the same order (a test checks). `mobile/index.html` sets `<html data-surface="mobile">`; `config.js` reads it into `SURFACE`, which the shell and `adapters/pwa.js` use. The home page (`index.html` at the root) links to both. On GitHub Pages both share the same origin, so they share the browser's records and sign-in on one device.

Not inside Claude: the artifact sandbox has no service worker, so install is offered only on the published site.

Why not a native app first: see [ADR 0003](adr/0003-installable-web-app.md). Why two front ends: [ADR 0006](adr/0006-two-front-ends.md).

## Hosting
- **GitHub Pages**: data stays in each browser. Deployed by `.github/workflows/deploy.yml` after the tests pass. At deploy, `tools/stamp_build.py` adds `?v=<commit>` to every script and stylesheet link, so a browser never mixes files from two releases (Pages lets browsers reuse files for 10 minutes).
- **Claude artifact**: shared database, AI reading and photo storage through `window.claude.use(...)`. Every capability may be missing; the code checks.
- **Proposed production** (architecture v0.2): modular monolith on AWS Sydney. The core and use-case layers move across unchanged; new adapters replace `store.js`.
