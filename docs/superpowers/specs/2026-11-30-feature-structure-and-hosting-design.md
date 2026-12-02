# Feature Structure and Hosting Design

## Intent

Organize JigsawMult by product area so code for authentication, puzzles, rooms, levels, and profiles can be found and changed together. Then configure Firebase Hosting and security headers for the existing single-page app. Keep all existing public routes and user-visible behavior.

## Goals

- Group feature pages, components, hooks, services, data, workers, and styles under `src/features/<feature>/`.
- Move app bootstrap and route declarations under `src/app/`.
- Place cross-feature components, hooks, services, utilities, styles, and shared assets under `src/shared/`.
- Update every source import, CSS import, worker reference, test import, and Vite HTML entry that points to moved files.
- Preserve route paths, legacy `?page=` redirects, room-code query parameters, shared-table links, lazy page loading, and browser back/forward behavior.
- Add Spark-compatible Firebase Hosting config for `dist`, SPA fallback, cache policy, and security headers.
- Begin CSP deployment in report-only mode. Permit only required Firebase, Google Fonts, Sentry, and reCAPTCHA v3 origins. Hash the existing inline theme script instead of allowing arbitrary inline scripts.
- Keep Functions and Storage undeployed and absent from Hosting config.

## Non-goals

- Change page design, route URLs, Firebase data shape, auth behavior, puzzle behavior, or public APIs.
- Move manifest, service worker, or favicon from `public/`.
- Split `App` state orchestration or `roomService` behavior as part of this structural pass.
- Enable CSP enforcement before report-only review.

## Constraints

- React 19, Vite 8, React Router, Canvas 2D, Web Worker, and Firebase Auth/RTDB/Firestore/Hosting.
- Firebase Spark only; no Cloud Functions, Cloud Storage, or billing-gated services.
- Preserve the current visual design and behavior. Structural moves must keep the project buildable between ownership changes.
- Keep `index.html` at repository root because Vite and Firebase Hosting expect it there.

## Approaches

1. **Keep type-based folders.** Lowest churn, but feature work remains spread across pages, components, hooks, services, and styles.
2. **Move only bootstrap and routing into `src/app/`.** Improves app-shell organization but leaves feature code distributed across type-based folders.
3. **Feature-first folders (chosen).** Group domain code under `src/features/`, keep cross-feature code under `src/shared/`, and place bootstrap and route ownership under `src/app/`. This matches the requested domain grouping while retaining clear shared and application boundaries.

## Proposed layout

```text
src/
  app/                 # app entry, root shell, route declarations and route helpers
  features/
    auth/               # auth dialog, auth hook/service, auth styles
    game/               # game page, canvas board, worker, puzzle engine and game styles
    levels/             # levels/admin pages, level card, catalog/data/service and styles
    rooms/              # join/together pages, chat, room hook/service and room styles
    profile/            # profile page and profile styles
  shared/
    components/         # UI used by multiple features
    hooks/              # app-wide hooks
    services/           # Firebase initialization, persistence, telemetry and audio
    utils/              # cross-feature helpers
    styles/             # global, theme, shared, mobile and animation styles
    assets/             # cross-feature sounds and other shared source assets
```

Feature-specific CSS and assets stay beside their feature. Puzzle artwork and thumbnails move with levels; game-only worker and board code move with game. Cross-feature sounds move with shared services.

## Routing and Hosting

- Keep the existing route table and canonical redirects, extracting route declarations from the shell into `src/app/router.jsx` if needed for a clean app boundary.
- Keep every current pathname and query-string contract unchanged.
- Update all import paths and `index.html` entry references after moves. Keep root `index.html` and Firebase config/rules at repository root.
- Configure Hosting `public: "dist"`, rewrite unmatched paths to `/index.html`, immutable long cache for `/assets/**`, and `no-cache` for `/`, `/index.html`, and `/sw.js`.
- Add report-only CSP, `X-Content-Type-Options`, frame denial, `Referrer-Policy`, and `Permissions-Policy` headers. The CSP will include the SHA-256 hash for the inline theme bootstrap and required provider origins.

## Verification

- Run the existing production build after each completed move group and at the end.
- Run existing route tests to confirm current path and query handling.
- Inspect built output to confirm the root HTML entry, route chunks, workers, fonts, and assets resolve.
- Check CSP with browser devtools in report-only mode while exercising email sign-in, Google popup sign-in, anonymous sign-in, RTDB room updates, Firestore reads/writes, fonts, and Sentry when configured.
- Do not deploy Firebase Hosting or enable CSP enforcement in this work.

## Builder decisions

- Use stable domain ownership for shared components: keep a component in a feature only when its consumers belong to that feature; otherwise move it to `shared/components/`.
- Move one feature group at a time and preserve the original import/export names.
- Use Firebase Hosting header `Content-Security-Policy-Report-Only` for the initial rollout.
