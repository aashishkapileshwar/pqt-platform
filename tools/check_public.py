#!/usr/bin/env python3
"""Fail if something that must not be public is about to be published.
Usage (from the repo root):  python3 tools/check_public.py
Extra words to block (for example people's names) go in tools/private_terms.txt, one per line.
That file is git-ignored, so the words themselves never reach the public repo."""
import re, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
PATTERNS = {
    "ABN or ACN": r"\b\d{2} \d{3} \d{3} \d{3}\b|\bA\.?B\.?N\.?\s*:?\s*\d|\bA\.?C\.?N\.?\s*:?\s*\d",
    "email (use example.com)": r"[\w.+-]+@(?!example\.com\b)[\w-]+\.[\w.]+",
    "street address": r"\b\d{1,4}\s+[A-Z][a-z]+\s+(Road|Rd|Street|St|Avenue|Ave|Highway|Hwy|Drive|Dr|Parade|Pde|Lane|Ln)\b",
    "card number": r"\b(?:\d{4}[ -]){3}\d{4}\b",
    "API key or token": r"(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})",
    "private Claude link": r"claude\.ai/(code/)?artifact/",
}
ALLOW = [r"name@company\.com", r"noreply@anthropic\.com"]
terms_file = root / "tools" / "private_terms.txt"
if terms_file.exists():
    for t in terms_file.read_text().splitlines():
        if t.strip() and not t.startswith("#"):
            PATTERNS[f"private term ({t.strip()[:2]}…)"] = r"\b" + re.escape(t.strip()) + r"\b"
SKIP_DIRS = {".git", "node_modules"}
TEXT = {".html", ".js", ".css", ".md", ".json", ".txt", ".csv", ".yml", ".yaml", ".py"}
bad = 0
for f in root.rglob("*"):
    if not f.is_file() or set(f.relative_to(root).parts) & SKIP_DIRS or f.suffix.lower() not in TEXT: continue
    if f.name in ("check_public.py", "private_terms.txt"): continue
    for n, line in enumerate(f.read_text(errors="ignore").splitlines(), 1):
        clean = line
        for a in ALLOW: clean = re.sub(a, "", clean)
        for label, pat in PATTERNS.items():
            if re.search(pat, clean, re.I if "private term" in label else 0):
                print(f"{f.relative_to(root)}:{n}: {label}: {line.strip()[:100]}"); bad += 1
print("check_public: OK" if not bad else f"check_public: {bad} problem(s). Remove them before publishing.")
sys.exit(1 if bad else 0)
