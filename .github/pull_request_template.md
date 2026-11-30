## What changed and why
<!-- One feature or fix per pull request. Small changes reach the live site faster and are easier to undo. -->

## Area
<!-- Which module(s)? If you changed a shared file (config.js, ui/util.js, adapters/store.js, ui/shell.js, core/*, CSS tokens), say so: the other person depends on it. -->

## Checks
- [ ] `python3 tools/check_public.py` passes (nothing sensitive: names, ABN, addresses, real emails, account numbers)
- [ ] Core rules tested: `node tests/run-node.js`, or open `/tests/` through `python3 tools/serve.py`
- [ ] Tried at phone width (375px) and desktop width, light and dark
- [ ] No errors in the browser console
- [ ] New business rules are in `app/js/core/` with a test; screens only call use cases
- [ ] Anything proposed or synthetic is labelled

## Is this fixing a broken release?
<!-- If yes: name the branch hotfix/..., link the incident issue, and say which merge it fixes. This feeds the change failure rate and time to restore. -->
