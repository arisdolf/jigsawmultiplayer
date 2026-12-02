# Phase 3: Spark-safe completions and account deletion

Status: complete locally. No Firebase deployment performed.

## Changes

- Confirmed client code has no Firebase Functions imports or calls. Completion writes go directly to `users/{uid}/completions/{id}`.
- Firestore rules allow owner-only completion reads, validated creates, no updates, and owner-only deletes for account deletion.
- Client recomputes achievements and XP from the signed-in user's completion records. These values are forgeable and must stay out of leaderboards.
- Account deletion reauthenticates email/password or Google users before cleanup, removes owned data and known room presence from Firestore and RTDB, then deletes the Auth user.
- Anonymous sessions can delete only while their sign-in is recent; stale sessions stop before data cleanup because anonymous Auth has no reauthentication credential.
- RTDB allows an authenticated user to delete only their own chat-throttle record so account cleanup can remove it.
- `functions/` remains legacy source. Never deploy it on Spark or run `firebase deploy --only functions`.

## Verification

- `npm.cmd test`: 9 files passed, 43 tests passed.
- `npm.cmd run build`: passed; Vite still reports the existing 1,101.76 kB main chunk warning.
- `git diff --check`: passed.
- Client search found no `callFirebaseFunction`, `httpsCallable`, `firebase/functions`, or Cloud Function `saveCompletion` call.

## Limits

- A determined user can forge personal completions, achievements, and XP. They are suitable only for personal progress.
- Shared room chat/history may remain after account deletion under the app's existing retention behavior.
- If Firebase rejects Auth deletion after the data cleanup despite successful reauthentication, the app reports that cleanup finished and asks the user to sign in and retry.
