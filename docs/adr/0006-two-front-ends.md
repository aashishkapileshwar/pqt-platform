# 0006 · A website for owners and admins, a separate phone app for staff
**Date:** 30/11/26 · **Status:** Accepted (refines 0003)

**Context.** In v0.6 one link served every role and could be installed, so the whole product felt like an app. The business wants a browser-based website for owners and administrators and a separate app for staff on their phones.

**Decision.** Two front ends over one code base. `app/` is the website: not installable, desktop layout, all roles. `mobile/` is the staff phone app: installable, works offline, phone layout at every width, staff sign-in only. Both load the same scripts from `app/js/`; `SURFACE` (from `data-surface` on the page) switches the differences. A home page at the root links to both. The website removes the service worker v0.6 installed.

**Consequences.** Rules, data and sign-in stay in one place, so a fix reaches both at once. Each script must be listed in both pages and in the phone app's cache list (tests check). A store-listed native app is still possible later by wrapping `mobile/` with Capacitor.
