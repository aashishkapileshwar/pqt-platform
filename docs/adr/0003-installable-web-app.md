# 0003 · Installable web app (PWA) for staff phones, not a native app yet
**Date:** 30/11/26 · **Status:** Accepted

**Context.** Staff need the app on their own phones (Android and iPhone), quick to open, working with a weak signal. The owner and administrator use a desktop browser. A native app means two more code bases (or a wrapper), app store accounts, review delays and device management.

**Decision.** One code base, installable as a progressive web app: manifest, icons, a network-first service worker for offline start, an install prompt and update prompt. Camera capture uses the browser's file input, which opens the phone camera.

**Consequences.** Every change reaches phones on their next online start, with no store release, which keeps lead time short. Limits: no push notifications on older iPhones, no background sync, and install on iPhone is manual (Share → Add to Home Screen). If those matter, wrap the same app with Capacitor for the App Store and Google Play; the code doesn't change.
