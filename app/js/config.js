/* ───────────── Configuration (site templates from the paper EOS reports) ───────────── */
const SITES = {
  TRU: { code:"TRU", name:"Truganina", state:"VIC", tz:"Australia/Melbourne",
    business:"Pearl Energy Truganina",
    columns:["POS 1","POS 2"], grades:["ULP 91","P95","PULP 98","Prem Diesel"],
    payments:["EFTPOS","Manual EFTPOS","AMEX","Motor Pass","Fleet Card","Accounts","Paid In","Paid Out","Other","Safe Drop"] },
  WWA: { code:"WWA", name:"Wee Waa", state:"NSW", tz:"Australia/Sydney",
    business:"Pearl Wee Waa NSW",
    columns:["Shift 1","Shift 2"], grades:["ULP 91","PULP 98","Prem Diesel"],
    payments:["EFTPOS","Manual EFTPOS","Mobil Card","AMEX","Motor Pass","Fleet Card","Accounts","Paid In","Paid Out","EFT Transfer 2","Safe Drop","Final Drop"] }
};
const PAY_KEY = { "EFTPOS":"tender_eftpos", "Manual EFTPOS":"tender_manual_eftpos", "AMEX":"tender_amex", "Mobil Card":"tender_mobil_card",
  "Motor Pass":"tender_motor_pass", "Fleet Card":"tender_fleet_card", "Accounts":"tender_account", "Paid In":"paid_in", "Paid Out":"paid_out", "Safe Drop":"safe_drop" };
const TOLERANCE = 5.00; // proposed till tolerance in AUD, to be set per site (open decision)
const DEMO = { site:"TRU", date:"2026-11-26" };

const MATCH_TOL = 0.005; // staff entries must match the receipt to the cent

const DOC_TYPES = {
  EOS_SHIFT_REPORT:{ label:"EFTPOS Receipts", sub:"Idealpos end-of-shift printout, one per POS", needsPos:true },
  PAID_OUT:{ label:"Paid-out receipt", sub:"Cash paid from the till: ice, hot food…", posOptional:true }
};
const LEGACY_TYPES = { EFTPOS_SETTLEMENT:"EFTPOS settlement", FUEL_CONTROL_WORKSHEET:"Fuel control worksheet", SAFE_DROP:"Safe drop docket", CASH_COUNT:"Cash count", CARD_RECEIPT:"Card receipt", OTHER:"Other document", AUTO:"Document" };
const typeLabel = t => DOC_TYPES[t]?.label || LEGACY_TYPES[t] || "Document";
const TYPE_ICON = {
  EOS_SHIFT_REPORT:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 11.5h6M9 15h4"/></svg>',
  EFTPOS_SETTLEMENT:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
  PAID_OUT:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/></svg>'
};
const KEYS = {
  EOS_SHIFT_REPORT:'pos_terminal (string, e.g. "POS 1"), audit_no, period_from, period_to (local ISO date-time), gross_sales, promotions, nett_sales, rounding, paid_out, paid_in, tender_cash, tender_eftpos, tender_manual_eftpos, tender_motor_pass, tender_fleet_card, tender_amex, tender_mobil_card, tender_account, cash_out, fuel_sales, shop_sales, safe_drop, cash_expected, cash_actual, cash_variance, fuel_litres_total, fuel_grades [{grade, litres, amount}], number_of_sales, refunds_amount, voids_amount, gst',
  EFTPOS_SETTLEMENT:'host, terminal_id, settlement_datetime, batches [{batch_no, status, sales_count, sales_amount, cash_count, cash_amount, refunds_count, refunds_amount, net_amount, cards [{scheme, count, amount}]}]',
  PAID_OUT:'receipt_no, receipt_datetime (local ISO date-time, e.g. "2026-11-25T06:16:12"), pos_terminal, amount (the amount paid out, as a positive number), description (what the cash paid for, including any handwritten note, e.g. "Ice", "Hot food"), supplier, payment_method, clerk'
};
const SAMPLES = [
  { id:"s-pos1", label:"POS 1 · EFTPOS Receipts", sub:"2 photos of one long printout", type:"EOS_SHIFT_REPORT", pos:"POS 1", files:["samples/tru-pos1-eos-part1.jpg","samples/tru-pos1-eos-part2.jpg"] },
  { id:"s-pos2", label:"POS 2 · EFTPOS Receipts", sub:"2 photos of one printout", type:"EOS_SHIFT_REPORT", pos:"POS 2", files:["samples/tru-pos2-eos-part1.jpg","samples/tru-pos2-eos-part2.jpg"] },
  { id:"s-paidout", label:"Paid-out receipt · hot food", sub:"Idealpos paid-out slip, $210, dated 25/11/26", type:"PAID_OUT", pos:"", files:["samples/tru-paid-out-251126.jpg"] }
];
// Demo entries: the paper figures for 26/11/26 with two deliberate typing errors (synthetic)
const DEMO_ENTRIES = {
  pay:{ "POS 1":{ "EFTPOS":39750.14, "Manual EFTPOS":1893.30, "AMEX":0, "Motor Pass":149.27, "Fleet Card":2445.65, "Accounts":163.00, "Paid In":0, "Paid Out":371.50, "Other":0, "Safe Drop":2960.00 },
        "POS 2":{ "EFTPOS":1644.88, "Manual EFTPOS":0, "AMEX":0, "Motor Pass":0, "Fleet Card":0, "Accounts":0, "Paid In":0, "Paid Out":0, "Other":0, "Safe Drop":0 } },
  sales:{ total:49267.37, fuel:39808.26, shop:9459.11, litres:18693.48 },
  litres:{ "ULP 91":5534.82, "P95":1662.22, "PULP 98":1572.13, "Prem Diesel":9924.31 }
};

/* ───────────── Sign-in, roles and permissions (demo accounts only) ─────────────
   A real build would use the organisation's sign-in (to be decided). Navigation is built
   from permissions; every view checks can() as well. */
const USERS = [
  { id:"u-staff-tru", name:"Demo staff, Truganina", initials:"ST", email:"staff.truganina@example.com", role:"staff", sites:["TRU"] },
  { id:"u-staff-wwa", name:"Demo staff, Wee Waa", initials:"SW", email:"staff.weewaa@example.com", role:"staff", sites:["WWA"] },
  { id:"u-owner", name:"Demo business owner", initials:"BO", email:"owner@example.com", role:"owner", sites:["TRU","WWA"] }
];
const ROLE_LABEL = { staff:"Site staff", owner:"Business owner" };
const PERMS = {
  staff: ["eos.capture","eos.submit","settings.self"],
  owner: ["recon.view","recon.review","bank.view","bank.upload","analytics.view","analytics.export","demo.load","settings.self"]
};
// Routes: label, permission, nav icon key, which nav group
const ROUTES = {
  today:     { label:"Today", perm:"eos.capture", icon:"today", group:"End of Shift" },
  capture:   { label:"Capture", perm:"eos.capture", icon:"cam", group:"End of Shift" },
  eos:       { label:"EOS report", perm:"eos.submit", icon:"form", group:"End of Shift" },
  overview:  { label:"Overview", perm:"recon.view", icon:"home", group:"Reconciliation" },
  reports:   { label:"Reports", perm:"recon.view", icon:"list", group:"Reconciliation" },
  bank:      { label:"Bank", perm:"bank.view", icon:"bank", group:"Reconciliation" },
  analytics: { label:"Analytics", perm:"analytics.view", icon:"chart", group:"Insights" },
  settings:  { label:"Settings", perm:"settings.self", icon:"gear", group:null }
};
const NAV = { staff:["today","capture","eos"], owner:["overview","reports","bank","analytics"] };
const HOME = { staff:"today", owner:"overview" };

/* ───────────── Owner review workflow (BRD: Open → Investigating → Resolved → Approved, with reopen) ───────────── */
const REVIEW = {
  OPEN:{ label:"Open", tone:"bad", next:["INVESTIGATING","RESOLVED"] },
  INVESTIGATING:{ label:"Investigating", tone:"warn", next:["RESOLVED","OPEN"] },
  RESOLVED:{ label:"Resolved", tone:"accent", next:["APPROVED","OPEN"] },
  APPROVED:{ label:"Approved", tone:"ok", next:["OPEN"] }
};

/* ───────────── Bank reconciliation (Day 2) ─────────────
   Expected settlements come from the EOS report figures staff submitted (latest revision).
   Windows are calendar days after the business date and are PLACEHOLDERS to confirm with the owner and bank. */
const TENDERS = [
  { k:"eftpos", label:"EFTPOS", pays:["EFTPOS"], lag:[1,3], match:/(MERCHANT|EFTPOS|NAB).*(SETTLE|SETL|STLMT)|SETTLEMENT.*EFTPOS/i, not:/MANUAL|AMEX|FLEET|MOTOR ?PASS|MOBIL/i },
  { k:"manual", label:"Manual EFTPOS", pays:["Manual EFTPOS"], lag:[1,3], match:/MANUAL/i },
  { k:"amex", label:"AMEX", pays:["AMEX"], lag:[1,4], match:/AMEX|AMERICAN EXPRESS/i },
  { k:"motorpass", label:"Motor Pass", pays:["Motor Pass"], lag:[1,5], match:/MOTOR ?PASS/i },
  { k:"fleet", label:"Fleet Card", pays:["Fleet Card"], lag:[1,5], match:/FLEET ?CARD|FLEETCARD|WEX/i },
  { k:"mobil", label:"Mobil Card", pays:["Mobil Card"], lag:[1,5], match:/MOBIL/i },
  { k:"cash", label:"Cash deposit (safe drops)", pays:["Safe Drop","Final Drop"], lag:[0,4], match:/CASH DEP|DEPOSIT.*CASH|CASH.*DEPOSIT|BANK@POST|COIN DEP/i }
];
const BANK_NOT_MATCHED = "Accounts (paid later by the customer), Paid In and Paid Out are not settled through the bank, so they are not matched.";
const BANK_VARIANCE_BAND = a => Math.max(100, Math.abs(a) * 0.02); // a credit this close to the expected amount is shown as a Variance, not unmatched
const BANK_STATUS = {
  MATCHED:{ label:"Matched", tone:"ok", icon:"check" },
  COMBINED:{ label:"Matched, combined", tone:"ok", icon:"check" },
  SPLIT:{ label:"Matched, split", tone:"ok", icon:"check" },
  VARIANCE:{ label:"Variance", tone:"warn", icon:"warn" },
  PENDING:{ label:"Pending", tone:"info", icon:"clock" },
  MISSING:{ label:"Not received", tone:"bad", icon:"x" },
  EXPLAINED:{ label:"Explained", tone:"accent", icon:"check" }
};
SITES.TRU.bank = { account:"Truganina operating account (synthetic)" };
SITES.WWA.bank = { account:"Wee Waa operating account (synthetic)" };
