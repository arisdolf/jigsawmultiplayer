# Phase 7 follow-up: Split room services and app hooks

Status: Complete locally. Owner approved the proposed split on 2026-12-02.

## Goal

Move room persistence and AppShell state into their owning modules while preserving existing behavior and every public `roomService.js` export.

## Architecture

- `roomService.js` remains a compatibility facade that re-exports the existing public functions, aliases, helpers, and constants.
- `localRoomStore.js` owns one shared instance of local-room cache, BroadcastChannel objects, and local subscriber sets. Never duplicate these maps.
- `roomServiceShared.js` owns helpers and constants shared across domain services. Domain modules import each other directly only where dependency direction is one-way; they never import the facade.
- Move table operations to `tableService.js`, session/chat/status operations to `roomSessionService.js`, subscriptions to `roomSubscriptions.js`, puzzle-piece operations to `puzzlePieceService.js`, and personal/shared history to `completionService.js`.
- Extract app data, saved-table state, and navigation state into `usePuzzleLibrary`, `useSavedTables`, and `useRoomNavigation` under `src/app/hooks/`. Keep workflows that coordinate hooks in `AppShell` to avoid cyclic hook dependencies.
- Keep routes, query strings, storage keys, Firebase paths, record fields, listener order, transaction shapes, and Firebase/local fallback behavior unchanged.

## Non-goals

- Add product behavior, routes, storage keys, Firebase operations, dependencies, or public service exports.
- Change room rules, shared-table IDs, room lifecycle, completion merging, or App Check configuration.

## Tasks

### Task 1: Characterize current public and local behavior

- [x] Add focused tests for local room persistence/snapshot, guest restore ownership, and account table-code lifecycle.
- [x] Keep `roomServiceFirestore.test.js` as the completion-path/field contract.
- [x] Run focused tests before extraction; all three new characterization tests pass against the current implementation. Task review is clean.

### Task 2: Extract shared local state and helpers

- [x] Move local-room singleton maps and storage/broadcast helpers into `localRoomStore.js`.
- [x] Move shared constants and cross-domain helpers into `roomServiceShared.js`.
- [x] Update `roomService.js` to use the new modules without changing its public API.
- [x] Run focused room tests, lint, and build; Task 2 review is clean.

### Task 3: Split service ownership

- [x] Move table, completion, room-session, subscription, and puzzle-piece APIs into their domain modules.
- [x] Keep internal dependencies one-way; domain modules must not import `roomService.js`.
- [x] Replace implementation in `roomService.js` with compatibility re-exports.
- [x] Assert all 37 old exports remain available and run focused room tests; review is clean.

### Task 4: Extract AppShell state hooks

- [x] Move puzzle data/recent-level state to `usePuzzleLibrary`.
- [x] Move saved-table loading/state/actions to `useSavedTables`.
- [x] Move route, room restoration, and navigation state to `useRoomNavigation`.
- [x] Keep cross-hook orchestration in `AppShell`; add stale-join UID/screen guard and cleanup.
- [x] Run route, room, auth, completion, and persistence tests; review is clean.

### Task 5: Verify and record completion

- [x] Run `npm.cmd test` (16 files, 70 tests), `npm.cmd run lint`, and `npm.cmd run build`.
- [x] Confirm all 37 facade exports match the pre-split API and internal services do not import the facade.
- [x] Review the changes; no browser interaction was needed for the local refactor. Preview sign-in remains unverified because browser control is unavailable.
- [x] Update the Phase 7 register and implementation report.

## Baseline

- `npm.cmd test`: 61 tests pass.
- `npm.cmd run lint`: passes.
- `npm.cmd run build`: passes with no oversized-chunk warning.

## Result

Room persistence, service APIs, and AppShell state now live in focused modules. `roomService.js` remains a compatibility facade with all 37 original exports. One stale-join race now checks the user and route, releases rejected room seats, and redirects home when auth changes on the invite route. Pending-invite behavior remains compatible with the original implementation.

- `npm.cmd test`: 16 files, 70 tests pass.
- `npm.cmd run lint`: passes.
- `npm.cmd run build`: passes; 2,348 modules transformed, with no oversized-chunk warning.
- Independent reviews: Task 2, Task 3, and Task 4 clean.
- Manual browser interaction: not run; the current browser-control pipe is unavailable. Hosting preview remains open through 2026-12-09 for an interactive sign-in check.
