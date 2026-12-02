# Feature Structure and Hosting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Reorganize JigsawMult source by feature, preserve all URLs and behavior, and configure Spark-compatible Firebase Hosting with report-only CSP.

**Architecture:** Keep `src/app/` for bootstrap and route ownership, `src/features/<domain>/` for domain pages and code, and `src/shared/` for cross-feature code. Keep the root Vite HTML entry and Firebase config files in place; rewrite every import to match the new ownership.

**Tech Stack:** React 19, Vite 8, React Router, Firebase Hosting, Firebase Auth/Realtime Database/Firestore, Windows PowerShell.

**Spec:** `docs/superpowers/specs/2026-11-30-feature-structure-and-hosting-design.md`

## Global Constraints

- Firebase Spark only; no Cloud Functions, Cloud Storage, or billing-gated services.
- Preserve the current visual design and behavior.
- Keep every current pathname and query-string contract unchanged.
- Keep root `index.html` and Firebase config/rules at repository root.
- Start CSP as `Content-Security-Policy-Report-Only`.
- Keep Functions and Storage undeployed and absent from Hosting config.

## Review Focus

- Legacy `?page=` URLs canonicalize to the same path after route module moves; use existing `tests/routes.test.js` expectations during review.
- `/join?room=...`, shared-table parameters, and room restoration survive route and import changes.
- `new URL(..., import.meta.url)` still resolves the puzzle worker after it moves.
- Vite `import.meta.glob` continues to include the eight bundled images and thumbnails after asset moves.
- CSS and source imports resolve in production build after all paths change.

---

### Task 1: Move shared and feature source files

**Files:**
- Move app bootstrap and shell: `src/main.jsx`, `src/App.jsx` to `src/app/`.
- Move auth source and styles to `src/features/auth/`.
- Move puzzle page, board, worker, engine, and game styles to `src/features/game/`.
- Move level pages, card, services, catalog, local assets, thumbnails, and styles to `src/features/levels/`.
- Move room pages, chat, hook, service, shared-table helper, and styles to `src/features/rooms/`.
- Move profile and legal pages and their styles to their feature folders.
- Move cross-feature components, hooks, services, utilities, global styles, and audio assets to `src/shared/`.
- Modify all importing source files, `index.html`, and existing tests to reference new locations.

**Interfaces:**
- Keep component, hook, and service exports unchanged.
- Preserve current route names, pathnames, lazy-loading behavior, and query parameters.

- [x] **Step 1: Move shared components, hooks, services, utilities, and global styles** into `src/shared/`; rewrite every resolved local import to the moved target.
- [x] **Step 2: Move auth, levels, rooms, profile, legal, and game files** into `src/features/<feature>/`; move feature-specific CSS and assets alongside their owners.
- [x] **Step 3: Update `src/features/levels/data/localLevels.js` image and thumbnail globs** to resolve the moved local artwork.
- [x] **Step 4: Update `src/features/game` worker URLs** to resolve `puzzleWorker.js` from its new path.
- [x] **Step 5: Update test imports** for moved route, level, game, and shared modules without changing test behavior.
- [x] **Step 6: Run `npm.cmd run build`** and resolve missing imports, assets, styles, or worker references.

### Task 2: Restore app entry and route wiring

**Files:**
- `src/app/main.jsx`: React root, providers, global startup.
- `src/app/App.jsx`: app shell, state coordination, lazy feature routes.
- `src/app/routes.js`: route normalization helpers moved from `src/utils/routes.js`.
- `index.html`: Vite module entry path.

**Interfaces:**
- `routes.js` retains `SCREEN_PATHS`, `screenPath`, `normalizeRoute`, `getRouteScreen`, and `readInitialRoute` signatures.
- React Router path strings and query-string behavior remain byte-for-byte equivalent in meaning.

- [x] **Step 1: Move `main.jsx`, `App.jsx`, and route helpers** into `src/app/` and fix imports.
- [x] **Step 2: Update `index.html` to `/src/app/main.jsx`** while keeping root HTML and inline theme bootstrap in place.
- [x] **Step 3: Confirm every existing route declaration remains present**, including canonical redirects and the wildcard fallback.
- [x] **Step 4: Run `npm.cmd run build`** and confirm lazy page chunks load from the feature folders.

### Task 3: Configure Firebase Hosting and security headers

**Files:**
- `firebase.json`: add Hosting public directory, headers, and SPA rewrite.
- No Functions or Storage deployment blocks.

**Interfaces:**
- Hosting publishes `dist`.
- `/assets/**` gets `public, max-age=31536000, immutable`.
- `/index.html` and `/sw.js` get `no-cache`.
- Report-only CSP includes Firebase Auth, Firestore, configured RTDB HTTPS/WSS, Google Fonts, Sentry, and reCAPTCHA v3 sources.
- The current theme script hash is `sha256-1wAMMk+WJme9s+9ZPhaEXeoEacgp/r5Ys+KHjUOdXoY=`.
- Other headers include `X-Content-Type-Options: nosniff`, frame denial, `Referrer-Policy`, and `Permissions-Policy`.

- [x] **Step 1: Add Hosting config** without changing database, Firestore, or emulator config.
- [x] **Step 2: Add cache headers and SPA rewrite** with static assets served before the fallback.
- [x] **Step 3: Add report-only CSP and security headers**; hash the current inline theme script and allow Firebase’s required Google API loader and reCAPTCHA script sources.
- [x] **Step 4: Run `firebase.cmd hosting:channel:deploy` only if a local preview channel is explicitly requested; otherwise report the Windows command without deploying.**
- [x] **Step 5: Document browser DevTools checks** for email, Google popup, anonymous auth, RTDB, Firestore, fonts, and configured Sentry while CSP remains report-only.

### Task 4: Final integrity review

**Files:**
- All moved source and updated paths from Tasks 1–2.
- `firebase.json` from Task 3.

- [x] **Step 1: Search for stale old source paths** in `src/`, `index.html`, `tests/`, and Vite config.
- [x] **Step 2: Parse `firebase.json` and confirm** `public: "dist"`, the SPA rewrite, cache headers, report-only CSP, and security headers.
- [x] **Step 3: Run `npm.cmd run build`** as final import and asset verification.
- [x] **Step 4: Report the new folder tree, preserved URL behavior, Hosting header values, and sign-in check steps.**
