# Phase 8: Bundle chunk budget

## Intent

Keep every emitted JavaScript chunk below Vite's default 500 kB warning threshold. Phase 7 recorded a 1,119.56 kB minified app entry (339.05 kB gzip), but did not record the Phase 8 threshold.

## Goals

- Emit no JavaScript chunk larger than 500,000 bytes after minification.
- Preserve current runtime behavior, route loading, Firebase initialization order, and optional Sentry and Analytics imports.
- Record the cold-load byte impact honestly.

## Non-goals

- Reduce total JavaScript downloaded by a cold home-page visit.
- Refactor room, auth, or persistence services.
- Raise Vite's warning threshold or add dependencies.

## Constraints

- Keep Firebase Spark compatibility and leave Functions undeployed.
- Initialize App Check before Firebase Auth, Realtime Database, or Firestore use.
- Preserve route and query-string contracts.
- Keep optional Sentry and Analytics imports asynchronous.

## Approaches

1. **Group Firebase dependencies into bounded output chunks (chosen).** Keep each Firebase service wrapper with its implementation, place Firestore's `re2js` and WebChannel dependencies together, and keep recursive dependency grouping disabled. This clears the oversized-chunk warning without changing service timing or behavior. It does not reduce the total cold-load JavaScript graph.
2. **Defer Firebase services behind new runtime boundaries.** This can reduce initial static imports, but the current home route requests Firestore immediately and the service split is broader. It changes load timing and needs separate functional review.
3. **Raise the warning limit.** This hides the oversized chunk and does not meet the budget.

## Acceptance

- Production build emits no JavaScript chunk above 500,000 bytes after minification and no Vite oversized-chunk warning.
- App Check initialization remains before Firebase service initialization.
- Existing route and feature behavior remains unchanged.
- Documentation states that total initial JavaScript remains approximately 1.13 MB minified across the static graph; chunk grouping is not a cold-transfer reduction.
