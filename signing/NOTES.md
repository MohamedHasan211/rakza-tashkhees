# Phase 5 state (local, not pushed yet)

Built and verified locally on 2026-12-10. Nothing pushed; no release cut.

Files changed: main.js (crypto + pack verify/rollback IPC), preload.js (api.pack, api.relaunch),
ui/ui.js (Settings card + analysis gate + rollbackPack), ui/pack.json (NEW, generated), package.json (1.2.0).
New, not for the app bundle: signing/pack-key.json (PRIVATE KEY, never upload), signing/sign-pack.js,
signing/verify-pack.js, signing/changelog.json.

To cut the release:
1. Upload to repo: app/main.js, app/preload.js, app/ui/ui.js, app/ui/pack.json, app/package.json (1.2.0),
   signing/verify-pack.js, signing/changelog.json, signing/sign-pack.js.
2. Workflow: add pack.json to the copy list and verify list; add a step running `node signing/verify-pack.js`
   before packaging; bump tag to v1.2.0.
3. Any change to ui/rules.js requires `node signing/sign-pack.js` again, or the build fails on purpose.

Tests: /tmp/apptest/packsettings.js (Settings card), packtamper.js (tampered pack blocks analysis),
packroll.js (rollback to a saved pack). Fake second pack at /tmp/udr3/Rakza/packs/1.1.0.

## Matcher fix (v1.2.0, same release)

ui/ui.js: resolveFormMap + applyResponse rewritten.
- exact title -> fuzzy token similarity (>=0.6, unique) -> anchored order alignment (type-aware LCS,
  anchors >=3, monotonic, count diff <=3).
- per-answer safety filter: choice value must be one of the question's options, scale 1..5,
  multi keeps only known options. Wrong placement drops instead of writing.
- Arabic-Indic digits converted for scale; itemId/questionId used, titles are only one signal.
- rec.google.lastPull {filled, missed, matched, byOrder} shown on the Google card.

Test: /tmp/apptest/matchtest.js (extracts the real functions from ui.js and runs 6 simulated forms).
Push status: BLOCKED. GitHub upload-form commit POST returns chrome-error, commit does not land.
Repo still has the old 91.7 KB ui.js and no pack.json. Do NOT push a partial set: a build without
pack.json would make the pack check block every analysis.
