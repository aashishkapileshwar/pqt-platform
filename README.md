# Pearl Energy · End of Shift reconciliation (proof of concept)

One system with two front ends that share the same rules and records:
- a **website** for business owners and administrators, used in a desktop or laptop browser, and
- a **phone app** for site staff, installed on Android or iPhone.

- **Staff** photograph the shift receipts and type the end-of-shift (EOS) report. Every figure is compared with the receipts. Staff can fix their own typing mistakes before they submit. Once submitted, the report and that day's receipts are final, and every figure staff changed along the way is kept in the report's history.
- **Business owners** see what is still different after staff submit, and review it through Open → Investigating → Resolved → Approved. They also upload the bank statement (CSV) to match card settlements and cash deposits to each day, and see sales and variance trends.
- **Administrators** set up sites, thresholds (till tolerance, bank variance band, settlement windows) and users. Every change needs a reason and is kept in a change log the owner can read. They also see how accurately receipts are read.

**Live demo:** https://aashishkapileshwar.github.io/pqt-platform/ (home page with both)
- Website: https://aashishkapileshwar.github.io/pqt-platform/app/
- Staff phone app: https://aashishkapileshwar.github.io/pqt-platform/mobile/

> **Demo only.** There are no real accounts. Sign in with a demo account on the sign-in page; any password works for those emails. Sample receipt figures are workshop evidence and are not authenticated. Everything marked **Synthetic** is made up. The app is read only: it never writes to the POS, bank or accounting system.

## Try it in five minutes
1. Open the **staff phone app** and sign in as **Demo staff, Truganina**. Tap the date → **Demo day** (Thu 26/11/26).
2. **Capture** → **Use a sample photo**. Read and confirm POS 1, POS 2 and the paid-out slip.
3. **EOS report** → **Type demo entries** → **Check against receipts**. Two typing errors show; fix them, add notes for the three shift discrepancies, and submit.
4. Open the **website** and sign in as **Demo business owner**. Open **Settings** → **Load synthetic November history**.
5. **Reports**: open the flagged 26/11 report, look at its **History** tab (the two typing fixes are listed as changed after the check), and update its review status.
6. **Bank** → **Use the sample statement** → check the columns → **Load**. The 26/11 Manual EFTPOS shows a −$5.68 variance; earlier days show a split batch, a fee and a missing Motor Pass settlement.
7. **Analytics**: sales by day, till variance against tolerance, payment mix, flags by type, and a CSV export.
8. Sign in as **Demo administrator**. Under **Rules**, change Wee Waa's till tolerance; under **Users**, add a staff member. **Review and save** with a reason. Open **Change log** (the owner sees it too), then sign in as the new user.

## Install the staff app on a phone
Open https://aashishkapileshwar.github.io/pqt-platform/mobile/ on the phone.
- **Android (Chrome, Samsung Internet):** tap **Install app** on Today or in Settings, or use the browser menu → **Install app**.
- **iPhone (Safari):** tap **Share** → **Add to Home Screen** → **Add**.

It opens full screen, works without a signal (records stay on the phone in this demo), and updates itself when a new version is published.

## What's in the repo
| Path | What it is |
|---|---|
| `index.html` | Home page: links to the website and the staff phone app |
| `app/` | The website, and the code both front ends share: plain HTML, CSS and JavaScript, with no build step |
| `mobile/` | The staff phone app: its page, app details (manifest) and offline cache (service worker). It loads its code from `app/js/` |
| `app/js/core/` | Business rules: pure functions, unit tested |
| `app/js/usecases/` | What each role can do; calls the rules and saves through a storage port |
| `app/js/adapters/` | Storage (shared database or this browser) and the installed-app support |
| `app/js/ui/` | Screens. See [CONTRIBUTING.md](CONTRIBUTING.md) for who owns what |
| `tests/` | Unit tests for the rules (`node tests/run-node.js`, or open `/tests/` in a browser) |
| `app/samples/` | Sample receipt photos (sensitive details masked) and their pre-read results |
| `docs/` | [Architecture](docs/architecture.md), [DORA delivery metrics](docs/dora.md), [decision records](docs/adr/), and how the two earlier prototypes were merged |
| `.github/workflows/` | CI on every pull request, deploy to Pages, weekly DORA report |
| `tools/serve.py` | Local server with caching off |
| `tools/check_public.py` | Fails if anything sensitive (ABN, address, email, names) is about to be published |
| `tools/stamp_build.py` | Run by the deploy: stamps the commit on script links, the build number and the offline cache |
| `tools/dora_metrics.py` | Deployment frequency, lead time, change failure rate and time to restore from git history |

## Run it locally
```bash
python3 tools/serve.py
```
Then open http://localhost:8770/ (website at /app/, staff app at /mobile/). Data is kept in that browser. Tests: http://localhost:8770/tests/, or `node tests/run-node.js`.

## How data is stored
- **GitHub Pages or local:** each browser keeps its own records. Staff and owner views see the same data only on the same device.
- **Inside Claude** (published as a Claude artifact): records go to a shared database, and receipt photos are read by AI. The same code detects which one it has.

Proposed values that still need sign-off: till tolerance ±$5, bank settlement windows and variance band (the administrator can change them, and each change is logged), how paid outs are checked, and the sign-in method.
