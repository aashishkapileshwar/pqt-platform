#!/usr/bin/env python3
"""Make the page for publishing as a Claude artifact: the artifact host adds its own <html>/<head>,
so this keeps only the title, stylesheets and body of app/index.html.
Usage: python3 tools/artifact_page.py <out.html>   (then publish <out.html> with app/ as the root for css/, js/ and samples/)"""
import re, sys, pathlib
src = (pathlib.Path(__file__).resolve().parent.parent / "app" / "index.html").read_text()
head = re.search(r"<head>(.*?)</head>", src, re.S).group(1)
keep = [l for l in head.splitlines() if re.match(r"\s*<(title|link)", l)]
body = re.search(r"<body>(.*?)</body>", src, re.S).group(1)
pathlib.Path(sys.argv[1]).write_text("\n".join(keep) + "\n" + body.strip() + "\n")
print("wrote", sys.argv[1])
