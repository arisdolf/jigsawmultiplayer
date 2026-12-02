# Phase 9: Lazy Firestore loading

## Intent

Let the app mount without downloading the full Firestore SDK. Phase 8 split the oversized entry into smaller chunks, but the initial static JavaScript graph still totals 1,130,443 minified bytes (about 344.20 kB gzip). A prototype that makes Firestore dynamic reduced the static graph to 668,811 bytes.

## Goals

- Keep the initial static JavaScript graph at or below 750,000 minified bytes.
- Load the full Firestore SDK through one shared asynchronous client boundary on first Firestore use.
- Preserve catalog, profile, completion, account-deletion, and level-edit behavior.
- Preserve App Check initialization before any Firestore API runs.
- Keep the bundled level catalog and local guest fallback available.

## Non-goals

- Defer Firebase Auth or Realtime Database.
- Replace Firestore with Firestore Lite or change its cache and query behavior.
- Change route URLs, room behavior, persistence semantics, or Firebase deployment settings.
- Reduce total JavaScript downloaded during a session that uses Firestore. This phase reduces the static graph needed to mount the app; Firestore still downloads when first used.

## Constraints

- Keep Firebase Spark compatibility and leave Functions undeployed.
- Preserve Firebase App Check initialization before Auth, Realtime Database, and Firestore use.
- Keep existing Firebase app identity and the full Firestore SDK.
- Keep all route and query-string contracts unchanged.
- Add no dependencies.

## Approaches

1. **Load Firestore through one shared lazy client (chosen by the user).** Remove static Firestore imports from the Firebase bootstrap and its service consumers. A shared async loader dynamically imports the existing full SDK and returns the SDK functions plus the Firestore client for the existing app. This keeps current data behavior and moves Firestore out of the app's static graph. The SDK still downloads when the current catalog or authenticated data effects first use Firestore.
2. **Switch reads to Firestore Lite.** This could reduce the package further, but changes SDK behavior and requires a separate compatibility review.
3. **Defer Firestore and Realtime Database together.** This could lower the graph more, but requires a wider room-service and listener-lifecycle refactor. The user selected Firestore-only scope.

## Acceptance

- A production build has an initial static JavaScript graph at or below 750,000 minified bytes, measured from the Vite entry and its static imports.
- Firestore and its `re2js`/WebChannel dependencies live in a dynamic chunk absent from the initial static graph.
- Existing Firestore operations retain the full SDK and current behavior.
- Firebase App Check initializes before the dynamic Firestore client can be created.
- Existing tests pass, including catalog fallback, auth linking, account deletion, and completion access.
- Documentation reports static graph size separately from total session downloads; no total-transfer reduction claim.
