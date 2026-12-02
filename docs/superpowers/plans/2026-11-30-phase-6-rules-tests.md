# Phase 6: Firebase Rules Emulator Tests

## Goal

Run Realtime Database and Firestore security-rule tests locally with the Auth, Database, and Firestore emulators. Use the demo project ID so tests cannot reach production Firebase services.

## Implementation

- `firebase.json` already configures Auth (9199), Realtime Database (9100), and Firestore (8180) emulators only.
- Added `@firebase/rules-unit-testing` as a development dependency.
- Added `tests/rules.emulator.mjs`, which seeds fixtures with rules disabled and exercises production rules with authenticated contexts.
- Added `npm.cmd run test:rules:emulator` to start the three emulators and run the suite.
- Completion documents remain owner-deletable for account removal. Other users cannot delete them; updates remain denied.

## Coverage

- Table owner isolation and code reclaim attempts.
- Non-member piece and chat writes.
- Rapid chat throttle attempts and forged sender IDs.
- Anonymous table creation denial.
- Cross-user completion write denial.
- Completion ID, whitelist, type, numeric-range, update, and owner-delete behavior.
- Non-admin level create, update, and delete denial; admin create positive control.

## Verification

- `npm.cmd run test:rules:emulator`: passed, 8 tests.
- Full `npm.cmd test`: passed, 12 files and 52 tests.

## Windows command

Install Firebase CLI if needed, then run:

```powershell
npm.cmd run test:rules:emulator
```

The script starts only local Auth, Realtime Database, and Firestore emulators with `demo-jigsawmult`.
