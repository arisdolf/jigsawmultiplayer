# Phase 8: Bundle chunk budget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep every emitted JavaScript chunk below 500,000 bytes after minification without changing runtime behavior.

**Architecture:** Use Rolldown output code-splitting groups in Vite. Keep Firebase service wrappers with their implementations, group Firestore with `re2js` and WebChannel, and do not recursively absorb dependencies into groups.

**Tech Stack:** Vite 8, Rolldown, React 19, Firebase Web SDK.

**Spec:** `docs/superpowers/specs/2026-12-02-phase-8-bundle-chunk-budget-design.md`

## Global Constraints

- Keep Firebase Spark compatibility and leave Functions undeployed.
- Initialize App Check before Firebase Auth, Realtime Database, or Firestore use.
- Preserve route and query-string contracts.
- Keep optional Sentry and Analytics imports asynchronous.
- Do not change service behavior, raise the chunk warning limit, or add dependencies.

## Review Focus

- Firebase wrapper and implementation modules stay in the same output group so chunks have no cycles.
- Firestore, `re2js`, and WebChannel stay together and below 500,000 bytes.
- Optional Sentry and Analytics imports remain asynchronous when configured.
- Chunk grouping does not claim lower total cold-load transfer; report the full initial static graph.

---

### Task 1: Configure and verify chunk groups

**Files:**
- Modify: `vite.config.js`
- Modify: `docs/README.md`
- Modify: this plan status and result

**Interfaces:**
- Preserve existing React and Tailwind Vite plugins.
- Add `build.rolldownOptions.output.codeSplitting` groups for Firebase Core and Firestore dependencies.
- Configure `includeDependenciesRecursively: false`.
- Name the groups `firebase-firestore` and `firebase-core`.
- Match `firebase-firestore` with `/node_modules\/(?:(?:@firebase|firebase)\/firestore|@firebase\/webchannel-wrapper|re2js)\//`.
- Match `firebase-core` with `/node_modules\/(?:(?:@firebase|firebase)\/(?:app|app-check|auth|component|database|logger|util)|idb|tslib)\//`.

- [x] Add the two named groups with the exact package matches above. Keep each `firebase/<service>` wrapper with the corresponding `@firebase/<service>` package.
- [x] Run `npm.cmd run build`; confirm exit code 0 and no Vite oversized-chunk warning.
- [x] Inspect emitted `dist/assets/*.js`; confirm largest chunk is at most 500,000 bytes.
- [x] Run `git diff --check`.
- [x] Update the document register and project state with the measured largest chunk and the initial static graph size. State plainly that total cold-load transfer did not materially decrease.

## Result

Complete locally. `npm.cmd run build` exited 0 with no Vite oversized-chunk warning. `git diff --check` passed.

| Initial JavaScript | Minified bytes | Gzip (Vite) |
| --- | ---: | ---: |
| Firebase Firestore | 463,135 | 139.54 kB |
| App entry | 394,113 | 121.63 kB |
| Firebase Core | 261,223 | 78.32 kB |
| JSX runtime | 11,972 | 4.71 kB |
| **Total initial static graph** | **1,130,443** | **Approximately 344.20 kB** |

All emitted JavaScript chunks meet the 500,000-byte budget. The initial static graph remains about 1.13 MB minified, and cold-load JavaScript transfer did not materially decrease.
