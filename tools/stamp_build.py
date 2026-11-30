#!/usr/bin/env python3
"""Stamp a release before it is published (run by .github/workflows/deploy.yml, not by hand).

GitHub Pages lets browsers reuse files for up to 10 minutes. Without this, a browser that opened the site
just before a release could load the new page with old scripts. This script:
  1. adds ?v=<commit> to every script and stylesheet link in the website and the phone app, so each release
     asks for fresh files and the files a page loads always come from the same release;
  2. writes app/version.json (version, commit, time), shown as the build number in Settings;
  3. puts the commit into the phone app's service worker, which retires the previous offline cache.

Usage: python3 tools/stamp_build.py <commit-sha> [root]   (root defaults to the repo folder)"""
import datetime, json, pathlib, re, sys

PAGES = ["app/index.html", "mobile/index.html"]


def stamp(root, sha):
    tag = sha[:12]
    if not re.fullmatch(r"[0-9a-f]{7,40}", sha):
        sys.exit(f"Not a commit id: {sha!r}")
    for page in PAGES:
        p = root / page
        html = p.read_text()
        html, n_js = re.subn(r'(<script src="[^"?]+\.js)"', rf'\1?v={tag}"', html)
        html, n_css = re.subn(r'(<link rel="stylesheet" href="(?!https?:)[^"?]+\.css)"', rf'\1?v={tag}"', html)
        if n_js < 10 or n_css < 1:
            sys.exit(f"{page}: expected the app's scripts and stylesheet, found {n_js} scripts and {n_css} stylesheets")
        p.write_text(html)
        print(f"{page}: {n_js} scripts and {n_css} stylesheet stamped ?v={tag}")
    version = re.search(r'^const APP_VERSION = "([^"]+)"', (root / "app/js/config.js").read_text(), re.M).group(1)
    built = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    (root / "app/version.json").write_text(json.dumps({"version": version, "commit": sha, "built_at": built}) + "\n")
    sw = root / "mobile/sw.js"
    text = sw.read_text()
    if '"__BUILD__"' not in text:
        sys.exit("mobile/sw.js: __BUILD__ placeholder not found")
    sw.write_text(text.replace('"__BUILD__"', f'"{tag}"'))
    print(f"version.json: v{version} {tag}; mobile/sw.js cache pearl-eos-{tag}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    stamp(pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else pathlib.Path(__file__).resolve().parent.parent), sys.argv[1])
