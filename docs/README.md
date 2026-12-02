# Project documentation

Use this page as the document register and update it whenever a project document is added, superseded, or completed.

## Register

| Document | Status | Notes |
| --- | --- | --- |
| [Feature structure and Hosting design](superpowers/specs/2026-11-30-feature-structure-and-hosting-design.md) | Approved and implemented locally | Source folders and import paths reorganized; Hosting uses report-only CSP. No Hosting deploy yet. |
| [Feature structure and Hosting plan](superpowers/plans/2026-11-30-feature-structure-and-hosting.md) | Complete | `npm.cmd run build` and `npm.cmd test` pass. CSP sign-in check remains a preview-channel task. |
| [Spark-safe completions and account deletion](superpowers/plans/2026-11-30-phase-3-spark-safe-completions-and-deletion.md) | Complete locally | Completion writes use Firestore client SDK; account deletion reauthenticates before cleanup. Functions stay undeployed. |
| [App Check setup](superpowers/plans/2026-11-30-phase-4-app-check.md) | Code complete; console setup pending | Uses reCAPTCHA v3 with a local-only debug-token path. Register and monitor before enforcing RTDB and Firestore. |
| [Guest account upgrade design](superpowers/specs/2026-11-30-phase-5-guest-account-upgrade-design.md) | Approved | Link sign-in credentials to the anonymous user; account conflicts keep the guest session active. |
| [Guest account upgrade plan](superpowers/plans/2026-11-30-phase-5-guest-account-upgrade.md) | Complete locally | Anonymous email/password and Google credentials link to the guest UID; conflicts preserve the guest session. Tests and build pass; live provider sign-in was not exercised. |
| [Firebase Rules emulator tests](superpowers/plans/2026-11-30-phase-6-rules-tests.md) | Complete locally | `npm.cmd run test:rules:emulator` passes 8 tests against local Auth, RTDB, and Firestore emulators. |
| [Lint and code health](superpowers/plans/2026-11-30-phase-7-lint-and-code-health.md) | Complete locally | Core lint/build work and the approved service/App split are complete; current test, lint, and build gates pass. |
| [Room service and App hook split](superpowers/plans/2026-12-02-phase-7-room-service-split.md) | Complete locally | Preserved all 37 facade exports; extracted store, five domain services, and three App hooks. Full suite passes 70 tests. |
| [Bundle chunk budget design](superpowers/specs/2026-12-02-phase-8-bundle-chunk-budget-design.md) | Approved and implemented locally | Groups Firebase dependencies into chunks within Vite's default 500 kB budget. |
| [Bundle chunk budget plan](superpowers/plans/2026-12-02-phase-8-bundle-chunk-budget.md) | Complete locally | Production build passes without an oversized-chunk warning. The largest chunk is 463,135 bytes, and the initial static JavaScript graph remains approximately 1.13 MB minified. |
| [Lazy Firestore design](superpowers/specs/2026-12-02-phase-9-lazy-firestore-design.md) | Approved | Keep the full Firestore SDK; target an initial static JavaScript graph at or below 750,000 minified bytes. |
| [Lazy Firestore plan](superpowers/plans/2026-12-02-phase-9-lazy-firestore.md) | Complete locally | After the Phase 7 refactor, initial static JavaScript graph is 671,032 bytes; full Firestore stays in a 463,328-byte dynamic chunk. Both fit their budgets. |
| [Persistent multiplayer design](superpowers/specs/2026-11-28-persistent-multiplayer-tables-design.md) | Historical; superseded | Its Functions-based proposal conflicts with the Spark-only cost rule. Do not implement or deploy that proposal. |
| [Persistent multiplayer plan](superpowers/plans/2026-11-28-persistent-multiplayer-tables.md) | Historical; superseded | Retained for decision history. Do not use as an active implementation plan. |

## Project state

- Phase 0: Spark compatibility work completed in the workspace. `functions/` remains legacy source and must stay undeployed.
- Phase 1: secrets and repository hygiene work completed in the workspace.
- Phase 2: Hosting configuration and source organization completed locally. CSP remains report-only; preview channel is deployed through 2026-12-09 and returns HTTP 200, but interactive sign-in remains unverified because browser control is unavailable.
- Phase 3: Client-only completion saving and account deletion completed locally. Completions, achievements, and XP remain user-editable; they are not leaderboard data.
- Phase 4: App Check initializes before Firebase services when a site key is configured. A reCAPTCHA v3 key is still missing; Console registration and verified-request monitoring remain manual steps. Enforcement stays off until metrics are checked.
- Phase 5: Guest accounts upgrade in place through email/password or Google linking. Credential conflicts keep the guest session active; progress does not merge into an existing UID.
- Phase 6: Emulator tests cover RTDB ownership, membership, chat throttle, and anonymous-table rules, plus Firestore completion and level rules. Owner completion deletes remain enabled for account removal; cross-user deletes are denied.
- Phase 7: Core lint/build work and the room-service/App split are complete locally. All 37 facade exports remain; the domain dependency graph is acyclic; 70 tests, lint, and build pass.
- Phase 8: Firebase Firestore is the largest emitted JavaScript chunk at 463,135 bytes. The app entry is 394,113 bytes and Firebase Core is 261,223 bytes. The initial static graph totals 1,130,443 bytes (about 1.13 MB minified), so cold-load JavaScript transfer did not materially decrease.
- Phase 9: Full Firestore loads through one shared async boundary. Current initial static JavaScript graph is 671,032 bytes, down from 1,130,443 bytes. The 463,328-byte Firestore chunk loads on first Firestore use; sessions that use Firestore still download it. Current suite has 70 passing tests; production build has no oversized-chunk warning.
- The code and route URLs stay unchanged in behavior after the file moves. Build and existing test suite pass.

## Documentation process

1. Put dated design documents in `docs/superpowers/specs/` and implementation plans in `docs/superpowers/plans/`.
2. Give each document a clear status: proposed, approved, in progress, complete, blocked, or superseded.
3. Update this register when a document or its status changes. Link the design and plan to each other.
4. Mark plan checkboxes as work completes. Record verification commands and results in the plan or status note.
5. Keep historical documents. Add a superseded notice when their requirements no longer apply; never leave an obsolete paid-service plan looking active.
6. Before ending a phase, record what changed, what was verified, what remains, and the next phase here.
