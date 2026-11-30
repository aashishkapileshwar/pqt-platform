# 0001 · Plain HTML, CSS and JavaScript with no build step
**Date:** 30/11/26 · **Status:** Accepted

**Context.** Two people edit the app with Claude. It must run unchanged on GitHub Pages and as a Claude artifact. A bundler or framework adds tooling both people must install and keep in step.

**Decision.** Classic scripts loaded in a fixed order (`app/index.html`), sharing globals. No npm dependencies in the app.

**Consequences.** Anyone can open the files and run `python3 tools/serve.py`. Load order matters, and globals can clash, so each area lives in its own file. Revisit if the app outgrows this (for example, when it moves to a real back end).
