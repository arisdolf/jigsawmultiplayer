# Phase 5: Guest account upgrade Implementation Plan

> **For agentic workers:** Use the existing implementation workflow. Steps use checkbox syntax for tracking.

**Goal:** Link email/password or Google credentials to an anonymous Firebase user without changing its UID.

**Architecture:** Keep provider linking in `authService.js`. Update `useAuth.js` with the returned user so React reflects the linked state. `AuthDialog.jsx` explains upgrade behavior and preserves the guest on credential conflicts.

**Tech Stack:** React 19, Firebase Authentication Web SDK, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-phase-5-guest-account-upgrade-design.md`

## Global Constraints

- Use Firebase Spark-compatible Auth only; do not add paid services or dependencies.
- Preserve UID and user data after successful linking.
- On `auth/credential-already-in-use`, `auth/email-already-in-use`, or `auth/account-exists-with-different-credential`, do not sign out or switch UID.
- Do not change visual design.

## Review Focus

- Anonymous user with a free email credential must keep UID after linking.
- Anonymous user with an existing credential must stay signed in as the guest after failure.
- Anonymous Google flow must use popup linking rather than popup sign-in.
- Ordinary signed-out sign-in and account creation must retain current behavior.
- React state must refresh after linking even when Firebase UID is unchanged.

---

### Task 1: Link credentials and preserve UI state

**Files:**
- Modify: `src/features/auth/services/authService.js`
- Modify: `src/features/auth/hooks/useAuth.js`
- Test: `tests/authServiceLinking.test.js`

**Interfaces:**
- Email auth methods accept existing `{ email, password, displayName }` values.
- Google auth keeps the current no-argument call.
- All methods return the Firebase user returned by the linking/sign-in API.

- [x] Write failing tests for email and Google linking from an anonymous user, same UID, and no sign-in fallback on conflict.
- [x] Run `npm.cmd test -- tests/authServiceLinking.test.js` and confirm the new cases fail.
- [x] Link anonymous email credentials with `EmailAuthProvider.credential` + `linkWithCredential`; link Google with `linkWithPopup`.
- [x] Keep existing create/sign-in calls when current user is not anonymous.
- [x] Update `useAuth` state with returned user after register/login/Google success.
- [x] Run the focused test and full `npm.cmd test` suite.

### Task 2: Explain linking and conflicts

**Files:**
- Modify: `src/features/auth/components/AuthDialog.jsx`
- Test: `tests/authDialogErrors.test.js` if error-copy behavior can be tested without adding UI dependencies.

- [x] Explain that linking keeps the current guest UID and progress.
- [x] Map credential conflict errors to clear guest-preserving choices; keep the current session active.
- [x] Show linking labels for anonymous users while retaining the current dialog layout.
- [x] Review signed-out copy and email/Google routing branches; live provider sign-in was not exercised.

### Task 3: Record and verify

**Files:**
- Modify: `docs/README.md`
- Modify: this plan status

- [x] Record implementation and verification results.
- [x] Run `npm.cmd run build` and `git diff --check`.

## Result

Completed locally. Anonymous email/password and Google flows link credentials to the existing UID. Credential conflicts leave the guest session active and explain that existing accounts do not merge guest progress. Verification: focused linking tests, full Vitest suite, production build, and `git diff --check` pass. Live Firebase provider sign-in was not exercised.
