# Pearl Energy · End of Shift reconciliation (proof of concept)

One web app for service-station staff and business owners. It works in a phone browser and on a desktop.

- **Staff** photograph the shift receipts and type the end-of-shift (EOS) report. Every figure is compared with the receipts. Staff can fix their own typing mistakes before they submit.
- **Business owners** see what is still different after staff submit, and review it through Open → Investigating → Resolved → Approved. They also upload the bank statement (CSV) to match card settlements and cash deposits to each day, and see sales and variance trends.

**Live demo:** https://aashishkapileshwar.github.io/pqt-platform/app/

> **Demo only.** There are no real accounts. Sign in with a demo account on the sign-in page; any password works for those emails. Sample receipt figures are workshop evidence and are not authenticated. Everything marked **Synthetic** is made up. The app is read only: it never writes to the POS, bank or accounting system.

## Try it in five minutes
1. Sign in as **Demo staff, Truganina**. Tap the date → **Demo day** (Thu 26/11/26).
2. **Capture** → **Use a sample photo**. Read and confirm POS 1, POS 2 and the paid-out slip.
3. **EOS report** → **Type demo entries** → **Check against receipts**. Two typing errors show; fix them, add notes for the three shift discrepancies, and submit.
4. Sign out. Sign in as **Demo business owner**. Open **Settings** → **Load synthetic November history**.
5. **Reports**: open the flagged 26/11 report and update its review status.
6. **Bank** → **Use the sample statement** → check the columns → **Load**. The 26/11 Manual EFTPOS shows a −$5.68 variance; earlier days show a split batch, a fee and a missing Motor Pass settlement.
7. **Analytics**: sales by day, till variance against tolerance, payment mix, flags by type, and a CSV export.

## What's in the repo
| Path | What it is |
|---|---|
| `app/` | The app: plain HTML, CSS and JavaScript, with no build step. GitHub Pages serves it as it is. |
| `app/js/` | One file per area. See [CONTRIBUTING.md](CONTRIBUTING.md) for who owns what. |
| `app/samples/` | Sample receipt photos (sensitive details masked) and their pre-read results |
| `docs/` | Design notes, including how the two earlier prototypes were merged |
| `tools/serve.py` | Local server with caching off |
| `tools/check_public.py` | Fails if anything sensitive (ABN, address, email, names) is about to be published |

## Run it locally
```bash
python3 tools/serve.py
```
Then open http://localhost:8770/app/. Data is kept in that browser.

## How data is stored
- **GitHub Pages or local:** each browser keeps its own records. Staff and owner views see the same data only on the same device.
- **Inside Claude** (published as a Claude artifact): records go to a shared database, and receipt photos are read by AI. The same code detects which one it has.

Proposed values that still need sign-off: till tolerance ±$5, bank settlement windows, how paid outs are checked, and the sign-in method.
