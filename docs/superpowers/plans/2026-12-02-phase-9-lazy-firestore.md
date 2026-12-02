# Phase 9: Lazy Firestore loading Implementation Plan

Status: Complete locally. Phase 9 closed with 61 passing tests and a 668,507-byte initial graph. After the Phase 7 refactor, current gates pass 70 tests and the graph is 671,032 bytes; build still has no oversized-chunk warning.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the initial static JavaScript graph at or below 750,000 minified bytes by loading the full Firestore SDK on first use.

**Architecture:** Add one shared lazy Firestore boundary that imports the existing full SDK and creates its client from the initialized Firebase app. Migrate Firestore service consumers to that boundary while keeping Auth, RTDB, App Check, data semantics, and route behavior unchanged.

**Tech Stack:** React 19, Firebase Web SDK 13, Vite 8, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-phase-9-lazy-firestore-design.md`

## Global Constraints

- Keep Firebase Spark compatibility and leave Functions undeployed.
- Preserve Firebase App Check initialization before Auth, Realtime Database, and Firestore use.
- Keep existing Firebase app identity and the full Firestore SDK.
- Keep all route and query-string contracts unchanged.
- Add no dependencies.
- Keep bundled catalog fallback, account deletion reauthentication order, and existing completion/profile/level writes.

## Review Focus

- Firebase Firestore has no static import from application source outside the shared lazy loader.
- Concurrent first uses share one Firestore client; failed module loads can retry.
- Account deletion does not begin data cleanup before reauthentication and Firestore client availability.
- Room completion records retain their existing fields, IDs, and Firestore paths.
- Initial static JS size counts the entry and all emitted static module preloads, but excludes dynamic imports.

---

### Task 1: Align the achievement-label test with its current export

**Files:**
- Modify: `tests/puzzlePresentation.test.js`

- [x] The focused baseline command `npm.cmd test -- tests/puzzlePresentation.test.js` fails because `ACHIEVEMENT_NAMES` is imported from `puzzlePresentation.js`, which no longer exports it.
- [x] Import `ACHIEVEMENT_NAMES` from `src/shared/utils/progress.js`, where it is currently exported alongside `ACHIEVEMENTS`.
- [x] Run `npm.cmd test -- tests/puzzlePresentation.test.js`; require all 5 tests to pass.

### Task 2: Add the shared lazy Firestore boundary

**Files:**
- Modify: `src/shared/services/firebase.js`
- Create: `src/shared/services/firebaseFirestore.js`
- Test: `tests/firebaseFirestore.test.js`

**Interfaces:**
- Export `app` from `firebase.js` so the lazy boundary uses the existing initialized Firebase app.
- Export `loadFirestore()` from `firebaseFirestore.js`.
- `loadFirestore()` returns `null` when Firebase is not configured. Otherwise it resolves to only the service-used Firestore functions (`collection`, `deleteDoc`, `doc`, `getDocs`, `orderBy`, `query`, `serverTimestamp`, and `setDoc`) plus `firestore`, the client created from the existing app. Keep the full SDK package, not Firestore Lite.
- Cache the in-flight and successful promise. Clear the cache when dynamic import or initialization rejects.

- [x] Write tests named `returns null without Firebase app`, `loads and memoizes the Firestore client`, `exposes only the Firestore exports used by services`, `shares an in-flight Firestore load`, and `retries after a failed Firestore load`. Assert no SDK load with no app, exactly the service-used API surface, and one client for concurrent calls.
- [x] Run `npm.cmd test -- tests/firebaseFirestore.test.js`; the first four tests fail because the lazy loader does not exist, and the export-surface test later catches the namespace-spread leak.
- [x] Remove the static Firestore import and client creation from `firebase.js`; export the initialized app without changing App Check ordering.
- [x] Add `firebaseFirestore.js` with the memoized dynamic loader; clear the cached promise after import or client creation failure.
- [x] Run `npm.cmd test -- tests/firebaseFirestore.test.js`; all five cases pass. The export-surface test first failed against namespace spread due leaked `getFirestore` and unused SDK exports.
- [x] Run `npm.cmd run build`; no oversized chunk warning. Firestore remains dynamic at 463,328 bytes; the initial static JS graph is 668,507 bytes.

### Task 3: Move service consumers to the lazy boundary

**Files:**
- Modify: `src/features/auth/services/authService.js`
- Modify: `src/features/levels/services/levelService.js`
- Modify: `src/features/rooms/services/roomService.js`
- Modify: `tests/authServiceDeletion.test.js`
- Modify: `tests/authServiceLinking.test.js`
- Modify: `tests/levelImages.test.js`
- Create: `tests/roomServiceFirestore.test.js`

**Interfaces:**
- Use `loadFirestore()` for every Firestore SDK function and client required by these services.
- Preserve existing exported service function names and return values.

- [x] Update `levelImages.test.js` so bundled defaults use the loader's rejected-import fallback and catalog/edit cases use the loaded SDK.
- [x] Update `authServiceLinking.test.js` so successful email and Google linking load Firestore for profile persistence.
- [x] Update `authServiceDeletion.test.js` so failed reauthentication never loads Firestore and successful reauthentication loads it before cleanup.
- [x] Add `roomServiceFirestore.test.js` cases named `reads completion records from the existing user path` and `writes completion records to the existing user path`; assert the path and record fields.
- [x] Run focused consumer tests; five new loader-boundary assertions fail before service changes.
- [x] Replace static Firestore imports in the three service modules with `loadFirestore()` calls inside existing async operations.
- [x] Keep account deletion reauthentication before loading Firestore and before any cleanup.
- [x] Keep local level and guest fallbacks on the same paths as before.
- [x] Run focused consumer tests; all 14 cases pass.

### Task 4: Verify the static graph and record Phase 9

**Files:**
- Modify: `docs/README.md`
- Modify: this plan status and result

- [x] Run `npm.cmd test`; all 61 tests across 14 files pass.
- [x] Run `npm.cmd run build`; exit code 0 and no Vite oversized-chunk warning.
- [x] Measure JavaScript referenced by the built HTML entry and its `modulepreload` links; total is 668,507 bytes, under 750,000.

```powershell
$html = Get-Content dist\index.html -Raw
$paths = [regex]::Matches($html, '(?:src|href)="(/assets/[^" ]+\.js)"') |
  ForEach-Object { Join-Path 'dist' ($_.Groups[1].Value.TrimStart('/').Replace('/', '\')) } |
  Select-Object -Unique
$bytes = ($paths | Get-Item | Measure-Object -Property Length -Sum).Sum
if ($bytes -gt 750000) { throw "Initial static JavaScript graph exceeds 750000 bytes: $bytes" }
Write-Output "Initial static JavaScript graph: $bytes bytes"
```

- [x] Confirm the Firestore chunk is absent from initial static preloads and still emitted as a 463,328-byte dynamic chunk.
- [x] Run `git diff --check`; it exits 0.
- [x] Update the Phase 9 register and project state with the measured graph size and first-use Firestore download behavior.

## Result

Complete locally. At Phase 9 completion, static graph was 668,507 bytes; dynamic full Firestore chunk was 463,328 bytes. Re-measured after the Phase 7 service/App hook refactor: static graph is 671,032 bytes, still under the 750,000-byte target; dynamic full Firestore chunk remains 463,328 bytes. The Firestore chunk downloads on first Firestore use, so sessions that use Firestore still download it.
