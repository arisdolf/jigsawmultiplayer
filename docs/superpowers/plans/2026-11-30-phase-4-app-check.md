# Phase 4: App Check

Status: code complete locally; Firebase Console registration and monitoring remain pending. No deployment or enforcement change performed.

## Implementation

- Initialize Firebase App Check once in `src/shared/services/firebase.js`, immediately after selecting the Firebase app and before Analytics, Auth, Realtime Database, or Firestore.
- Use the Firebase Web SDK's `ReCaptchaV3Provider` and automatic token refresh.
- Use `VITE_FIREBASE_APPCHECK_SITE_KEY` for the public site key.
- Use `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN` only in development. `true` asks the SDK to generate a local debug token; a registered token string can also be supplied. Keep this value in ignored `.env.development.local`, never `.env.example` or production builds.
- App Check is no-cost on Spark, subject to quotas. Standard reCAPTCHA v3 allows up to 1,000,000 calls/month per domain; above quota it fails open with a 0.9 score rather than requiring a paid upgrade.
- Do not use reCAPTCHA Enterprise. Do not enable enforcement for Authentication, Functions, or Storage. Authentication App Check requires Identity Platform; Functions and Storage are outside this project scope.

## Firebase Console steps

1. In the reCAPTCHA Admin Console, create a reCAPTCHA v3 site key for the production host. Copy both site and secret keys. Do not add `localhost` to the production key.
2. In Firebase Console, open **Security → App Check → Apps**, choose the Web app, register it with the reCAPTCHA v3 provider, and enter the reCAPTCHA secret key.
3. Put the matching public site key in ignored `.env.local` as `VITE_FIREBASE_APPCHECK_SITE_KEY=...`.
4. For local development, set `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=true` in ignored `.env.development.local`, run `npm.cmd run dev`, and copy the `AppCheck debug token` from the browser console. Register it under **Security → App Check → Apps → Web app menu → Manage debug tokens**. Keep the token private. Use the registered token string in `.env.development.local` on another browser or machine.
5. Deploy the SDK-containing web build before enforcement. In **Security → App Check → APIs**, inspect **Realtime Database** and **Cloud Firestore** request metrics. Confirm normal app activity appears as verified and investigate outdated, invalid, or unknown-origin requests.
6. After verified traffic is stable, open each product's metrics in **Security → App Check**, click **Enforce**, and confirm. Enforcement can take up to 15 minutes. Leave Authentication, Functions, and Storage unenforced.

## Verification

- `npm.cmd test -- tests/appCheck.test.js` covers provider setup, missing configuration, and development-only debug-token activation.
- Manual local check: with enforcement still off, confirm sign-in, Firestore reads/writes, and RTDB room activity work. Register the generated debug token before testing against an enforced production backend.
