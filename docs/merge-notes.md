# Merging the two prototypes (v0.5, 30/11/26)

Two prototypes of UC-01 (End-of-Shift reconciliation) were built separately with Claude:

- **Build A, End of Shift POC v0.4:** a working mobile web app. It does real photo capture and AI reading, compares staff entries with the receipts by rule, flags differences at two levels, and stores data.
- **Build B, Pearl Energy UI prototype:** a design-canvas prototype at desktop, tablet and phone widths. It has sign-in, roles, owner screens, bank statements and sales analytics, but it runs on fixed demo data.

This repo (v0.5) is one app that keeps the strongest parts of each.

## Side by side
| Area | Build A | Build B | v0.5 keeps |
|---|---|---|---|
| Format | Plain HTML/JS, runs anywhere | Design-canvas components; needs the canvas runtime | **A**: plain files, so GitHub Pages and both people can edit |
| Sign-in and roles | Staff / Owner switch | Sign-in page, demo accounts, permission-based navigation, "no access" page | **B** |
| Branding and layout | Phone frame | Pearl Energy navy and blue, Inter type, sidebar on desktop, icon rail on tablet, light and dark themes | **B**, plus bottom tabs on phones for staff |
| Receipt capture | Real photos, SHA-256, AI reading, sensitive-detail filter | File count only; values fixed in the code | **A** |
| Staff check | Every figure compared with the receipts by rule; fix or explain; two levels | "Fix or explain" with reasons; checks the fixed values | **A**'s rules, which **B**'s pattern already matches |
| Owner review | Mark as reviewed | Open → Checked → Closed, note required, history | **BRD statuses**: Open → Investigating → Resolved → Approved, with reopen, note required, history |
| Bank statements | None | Upload screen with matching rules, but the lines are pre-tagged sample data and no CSV is read | **New**: real CSV reading, column check, duplicate skipping, matching against submitted EOS figures |
| Analytics | None | Department sales for one day, with CSV export | **New**: trends from submitted reports, with **B**'s KPI tiles and CSV export |
| Calendar | None | Month grid with Day 1 and bank chips | **B**'s idea, built on real data |
| Storage | Shared database in Claude; this browser elsewhere | Memory only; lost on reload | **A** |
| Accessibility | Labels and focus | Error summaries, aria-invalid, tabs, Escape to close | Both |

## Bank matching in v0.5
- **Reading the CSV:**
  - Works with or without a header row. Takes either signed amounts or separate Debit and Credit columns.
  - Reads dates as dd/mm/yy, d Mon yy or ISO, and reads $, commas, brackets and CR/DR on amounts.
  - The owner checks the detected columns and a preview before anything is loaded.
- **Duplicates:** a line already loaded (same date, description, amount and balance) is skipped, so overlapping statements are safe.
- **Credits, not debits (confirmed 30/11/26):** the app matches money coming in (card settlements and cash deposits). Debits are loaded and listed but not matched.
- **What is expected:** for each submitted EOS report (latest revision), the totals across POS columns for EFTPOS, Manual EFTPOS, AMEX, Motor Pass, Fleet Card, Mobil Card and cash (Safe Drop and Final Drop).
- **Matching passes:**
  1. One credit for one day, to the cent.
  2. One credit for two to four consecutive days (Combined).
  3. Two credits for one day (Split).
  4. A credit within $100 or 2% (Variance).
  5. Anything left: Pending inside its settlement window, Not received after it.

  Credits left over are listed as unmatched. The owner can explain any variance, missing settlement or unmatched credit with a note.
- **Placeholders to confirm:** the settlement windows, the variance band, one account per site, and the fee rules.

## Not done yet
- Excel (.xlsx) statements. PDF statements need OCR.
- Real sign-in (Microsoft or Google), real roles and site access, notifications to the owner.
- Build B's admin screens: site configuration and OCR accuracy review were added in v0.6 (with rules, users and a change log). POS data uploads and department-sales analytics still need Idealpos exports.
- Matching debits (fuel supplier invoices) to deliveries, which is UC-02.
