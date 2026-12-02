# Phase 7: Lint and code health

Status: Core lint/build work complete locally. Owner approved the service split on 2026-12-02; implementation is in progress.

## Work completed

- Enabled `react-hooks/set-state-in-effect` and `react-hooks/refs` through the recommended ESLint rules instead of disabling them globally.
- Excluded `functions/` from lint because it remains undeployed on the Spark plan.
- Fixed hook dependencies and state/ref/purity issues in `App.jsx`, `useRoom.js`, `GamePage.jsx`, `TogetherPage.jsx`, `AdminPage.jsx`, `useAuth.js`, `AuthDialog.jsx`, `PuzzleBoardRenderer.jsx`, and `PuzzleBoardSync.js`.
- Removed the old `exhaustive-deps` suppressions from `PuzzleBoardRenderer.jsx` and `PuzzleBoardSync.js`. Their callbacks now use current effect-event values or stable dependencies.
- Updated `useFocusTrap` to call the latest Escape handler and list its setup dependencies. Removed its stale dependency suppression.
- Fixed auth error formatting and level data cleanup; moved the auth error text helper to `src/features/auth/utils/authErrorText.js`.
- Moved achievement labels into shared progress utilities and unified duration-part calculations. Profile completion and total-time labels use the shared formatters.
- Replaced the Edges and Gather text symbols with Lucide `ScanLine` and `Combine` icons.
- Follow-up review found and fixed behavior regressions: contribution snapshots no longer rerender on ordinary piece moves; initial completion skip survives a late session ID; fullscreen state clears at celebration end; shared-room navigation detaches local state immediately, cleans up joins that finish after navigation, and retries an open blocked during cleanup.
- No lint suppressions were added. The remaining `react-refresh/only-export-components` suppression in `PuzzleBoardRenderer.jsx` is file-scoped and documents the intentional hook/constants export arrangement.

## Persistence split audit

`persistenceAdapter.js` wraps browser storage, but `roomService.js` still owns backend selection and most Firebase/local behavior. It does not use `persistence.run()`.

Functions with Firebase/local branches:

- Tables: `saveUserTableCode` (`registerTable` alias), `getUserTableCode`, `getUserTableCodes`, `tableExists`, `createNewTable`, `getUserTableDetails`, `deleteTable`.
- Shared table: `enterSharedRoom`, `tickSharedClock`, `recordSharedCompletion`, `getSharedHistory`.
- Room sessions: `createRoom`, `joinRoom`, `subscribeRoom`, `setRoomStatus`, `sendRoomMessage`, `leaveRoom`.
- Puzzle state: `initializePuzzle`, `resetRoomPuzzle`, `lockPiece`, `movePiece`, `releasePiece`, `movePieces`, `moveGroup`, `releasePieces`.
- Completion records: `recordCompletion` has separate Firebase/local writes. `getUserCompletions` intentionally merges remote and local records.
- Mixed/remote-only helpers: `subscribeConnectionStatus` reports remote state or local availability; `heartbeatShared` is remote-only; `throttleJoinAttempt` combines an in-memory limit with an RTDB transaction; `getSharedHistoryForTables` coordinates reads.

All browser storage calls in `roomService.js` already use the adapter. `App.jsx` still has browser-only helpers that call `localStorage` directly: `readActiveRoom`, `rememberActiveRoom`, `forgetActiveRoom`, `readRecentIds`, `rememberLevel`, `storeVisit`, and `readVisitCount`.

Proposed split, preserving `roomService.js` as a compatibility facade:

1. `tableService.js`: table codes, membership, and deletion.
2. `roomSessionService.js`: create/join/leave, room status, chat, and shared clock.
3. `roomSubscriptions.js`: room and connection listeners.
4. `puzzlePieceService.js`: board setup, reset, locking, and movement.
5. `completionService.js`: personal completions and shared history.
6. `localRoomStore.js`: local room cache, browser storage, and `BroadcastChannel` behavior.

Extract `usePuzzleLibrary`, `useSavedTables`, and `useRoomNavigation` from `App.jsx`. Preserve storage keys, table-code migration, completion merging, transaction shape, and listener event order. Implementation is tracked in [Phase 7 follow-up: Split room services and app hooks](2026-12-02-phase-7-room-service-split.md).

## Verification

- `npm.cmd run lint`: passed with no errors or warnings.
- `npm.cmd run build`: passed. Main JS bundle is 1,119.56 kB (339.05 kB gzip), above the Phase 8 target.
- `git diff --check`: passed.
- Unit tests were not run in this phase.

## Manual checklist

- Finish a puzzle, enter fullscreen during celebration, and confirm completion dialog appears after celebration.
- Open an already-completed shared room while room metadata arrives before game session data; confirm no celebration replay.
- Drag unplaced pieces and confirm contributor counts stay stable; place or remove a piece and confirm counts update.
- Leave a shared game while RTDB is slow, return to Together, and confirm the old room does not block re-entry.
- Navigate away while a shared-table join is pending; confirm the abandoned seat is released, and returning to Together retries the open.
- Open and close dialogs with Escape after changing the close callback; confirm latest callback runs.
