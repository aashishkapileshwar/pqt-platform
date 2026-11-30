# End of Shift: UC-01 End-of-Shift Reconciliation POC (v0.3, 30/11/26)

The app was called "ShiftClose" up to v0.2.1.

A mobile web app you can demo. It is published privately (only you can open it until you share it): https://claude.ai/artifact/SQDcvy7VsF3wogrtQ4Emrr. Version 0.1 is kept in `archive/`.

## v0.4 changes (30/11/26): no sensitive details
- The ABN, ACN, street address and email are removed from the site settings and the site picker.
- The handwritten EOS form and its "See the paper form" button are removed, because the form shows a staff name. The form is kept in `archive/`.
- The ABN and address are blanked out on the paid-out sample photo. The unmasked original is in `archive/`.
- The AI is told not to capture ABN/ACN, addresses, phone numbers, emails, card numbers, approval codes or names. `scrubSensitive()` also strips any such line by rule before a receipt is saved.
- The public copy is now built by `tools/build_public_site.py`. See `HOSTING.md` for GitHub Pages.

## v0.3 changes (30/11/26)
- **Renamed:** the app is now **End of Shift**. The Idealpos end-of-shift printout is labelled **EFTPOS Receipts** (one per POS or shift). The internal type `EOS_SHIFT_REPORT` is unchanged.
- **Site picker:** tap the site name to switch site. Truganina VIC (POS 1/2) and Wee Waa NSW (Shift 1/2) are set up; Wee Waa uses its own payment rows and grades. There is no Wee Waa demo data.
- **Clear data (v0.3.1):** the demo banner on Today is gone. Tap **i** (top right) → **Clear data** → **Clear all data**. This permanently deletes every receipt and EOS report for all sites, their stored photos and local drafts, then opens Truganina 26/11/26 with a blank form. To switch to the demo day without clearing, tap the date → **Demo day**.

## v0.2.1 changes (30/11/26)
- **NAB EFTPOS settlement capture removed for now.** Capture has two types: End of Shift tape (per POS) and paid-out receipt. The NAB sample photo is in `archive/`.
- **Confirm figures fixed.** In the published page, records from the shared database are read-only objects; confirming edited them in place and failed silently. The app now works on copies and shows an error if a save fails. After confirming, staff go back to **Today**.

## What changed from v0.1
- **Simpler capture.** There are three document types:
  - End of Shift tape (per POS)
  - **Paid-out receipt** (new)

  The fuel control worksheet and the Daily Recon report are no longer on the capture screen. The EOS report is typed on its own screen.
- **Staff type the EOS report.** The "Fill from receipts" button has been removed, so the app can compare what staff enter with what the receipts say.
- **Comparison and two levels of flags** (described below).
- **Owner view** of submitted reports.
- **The fuel-by-grade dips section is removed.** Litres by grade (POS) stays, because the tapes print it.

## How it works
1. **Capture receipts.** Each photo is saved first, with:
   - an ID `RCP-<SITE>-<YYMMDD>-<5 chars>`
   - the time it was saved
   - who uploaded it
   - a SHA-256 fingerprint

   The photo is then read with Claude vision. Staff check the key figures and confirm them. Corrections are kept beside the original reading.
2. **Type the EOS report:** sales, litres by grade, payments per POS, drive off and notes. Totals and the variance work out as you type.
3. **Check figures** (Level 1, staff).
   - Every entered figure is compared with the receipts by rules, not AI:

     | Entered on the EOS report | Compared with |
     |---|---|
     | Each payment row × POS | That POS's tape (EFTPOS, Manual EFTPOS, AMEX, Motor Pass, Fleet Card, Accounts, Paid In, Paid Out, Safe Drop) |
     | Total, fuel and shop sale, total litres | The POS tapes added together |
     | Litres by grade | The POS tapes added together |
     | Fuel + shop | The staff member's own total sale |

     Entries must match to the cent.
   - Entries that differ are marked red on the form. Each one has a **Fix entry** button that jumps to the field. If the staff member's figure is right, they can keep it and say why.
   - The check can be run as many times as needed.
4. **Shift discrepancies.** These come from the receipts themselves, so retyping won't clear them. Staff add a note for the owner:
   - till variance outside tolerance, with the tape's cash over/short shown per POS
   - paid outs without a receipt (POS paid out vs paid-out receipts)
   - a paid-out receipt dated outside the shift period
   - a paid out with no description
   - a POS with entries but no tape
5. **Submit.** Staff enter their operator name and a declaration. Anything still open goes to the owner, and the status becomes **FLAGGED**. If nothing is open, the status is **SUBMITTED**.
6. **Owner** (Level 2). The Staff / Owner switch shows a badge count of reports to review. Each flagged report shows:
   - total sale, payments TOTAL, variance and the number of flags
   - how many entry differences staff fixed before submitting
   - each flag: entered figure, receipt figure, difference, staff note and a link to the receipt photo
   - the figures entered by staff

   The owner marks the report as reviewed, with a note. The app only informs: it writes nothing to the POS, bank or Xero.

## Demo result (Truganina 26/11/26 samples)

**Demo entries** are the paper figures with two deliberate typing errors (synthetic):
- POS 1 EFTPOS typed as 39,750.14 instead of 39,705.14
- POS 1 Paid Out typed as 371.50 instead of 317.50

**First check:** 2 entries differ, 3 shift discrepancies, variance +$110.37.

**After fixing the two entries:** 16 figures match and the variance is back to **+$11.37**, which equals the paper form. These remain:

| Flag | Detail |
|---|---|
| Till over by $11.37 (outside ±$5) | POS 1 tape cash over $13.55; POS 2 tape short $2.00 |
| Paid outs without a receipt | POS paid out $317.50; receipts $210.00; gap $107.50 |
| Paid-out receipt outside the shift | $210 hot food slip dated 25/11/26 06:16; the shift ran 25/11 18:34 to 26/11 18:41 |

I tested the full flow locally at 375px: capture, check, fix, submit, owner review and amend. Live AI reading only runs in the published page inside Claude.

**Sample note:** the only paid-out photo available is from 25/11/26, which is why it shows as outside the shift. A 26/11/26 paid-out slip would show the match path.

## Where data is kept
| Store | Contents |
|---|---|
| `receipts/{RCP-id}` | site, business_date, pos, document_type (EOS_SHIFT_REPORT / PAID_OUT), status, captured_at, uploaded_by, photos[{sha256, asset_id, thumb}], extraction{engine, result}, key_fields_confirmed, corrections[], checks[] |
| `eos_reports/{EOS-id}` | site, business_date, status (DRAFT / SUBMITTED / FLAGGED), revision, operator, sales, litres, pay, drive_off, computed, reasons{flag id → note}, checks_run, first_check, check_log[], discrepancies[{group entry/shift, label, entered, expected, diff, src receipt IDs, reason}], compare_summary, compare_info, linked_receipts, owner_review{by, at, note}, history[] |

## Assumptions and open points (for Amity / Ravikumar)
1. **Variance formula (proposed):** TOTAL = payment rows + paid out + safe drop − paid in; variance = TOTAL − total sale. This matches the Truganina form. Wee Waa uses the POS cash count.
2. **Tolerances:** ±$5.00 for the till is a placeholder. Entries must match the receipt to the cent. Both need setting per site.
3. **Paid outs:**
   - On the Idealpos tape the tender total equals nett sales less paid outs (47,620.49 − 0.18 − 317.50 = 47,302.81), so paid outs already reduce the cash the POS expects.
   - The app checks that every dollar paid out has a receipt, with a description and a date inside the shift.
   - Should paid outs be checked per POS and per item, or by day total as now?
4. **NAB settlement (removed for now):** to bring it back, we need to know which batch belongs to which POS, and how cash-out, Motor Pass and Fleet Card settle.
5. **Roles:** the Staff / Owner switch is a demo stand-in. A real build needs sign-in roles, site access and notifications (email or push) to the owner.
6. **Not in this POC:**
   - fuel dips (UC-02)
   - Idealpos or bank integration
   - offline capture
   - native packaging (this is a mobile web app)

## Files
- `public_site/` and `End_of_Shift_public_site.zip`: a static copy for GitHub Pages or another public host (no sign-in). AI reading is off and data stays in each browser. Rebuild with `python3 tools/build_public_site.py`; see `HOSTING.md`.
- `index.html`: the app. Capabilities:
  - `sample` (images)
  - `db`
  - `user` (profile)
  - `assets` (upload: interact)
- `samples/`: the photos (POS 1 and 2 tapes, paid-out slip, handwritten EOS form) and `extractions.json`, the pre-read results used when AI reading isn't available. The operator name is redacted.
- `archive/`: v0.1 app and README, and the fuel worksheet and NAB sample images.
- Run locally: `.claude/launch.json` → `shiftclose-poc` (port 8765). Wrap the page in a doctype and viewport meta to avoid quirks mode.
