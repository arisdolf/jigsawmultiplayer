# JigsawMult

Cozy shared jigsaw rooms built with React, Vite, Tailwind CSS, Lucide, and Firebase.

## Run locally

```powershell
npm install
npm run dev
```

Use Node.js 22 for local development.

Without Firebase credentials, development uses bundled puzzle records, browser local storage, and BroadcastChannel for collaboration between tabs. Each tab gets its own guest identity. Cloud accounts, cross-device rooms, and protected publishing need Firebase setup.

## Code organization

- `src/app/` owns app startup, route normalization, and the routed app shell.
- `src/features/` groups authentication, game, home, legal, levels, profile, and room code by domain.
- `src/shared/` holds components, hooks, Firebase services, utilities, global styles, and assets used across features.
- `tests/` holds unit and local emulator checks.

## Firebase setup

1. Copy `.env.example` to `.env.local`. Copy Web App values from Firebase Console. Keep service-account JSON out of the repository.
2. Enable Email/Password, Google, and Anonymous sign-in in Firebase Authentication.
3. Create Cloud Firestore and Realtime Database.
4. Set `FIREBASE_SERVICE_ACCOUNT_PATH` and `FIREBASE_ADMIN_UID` in `.env.local`. Use a service account with Firebase Admin permissions.
5. Sign in to Firebase CLI and select the project: `npx firebase-tools login`, then `npx firebase-tools use --add`.
6. Seed editable levels and grant the admin claim: `npm run seed:firebase`.
7. Reauthenticate after setting the claim. Admin access comes from the signed Firebase token.
8. Deploy Realtime Database and Firestore rules:

```powershell
npx firebase-tools deploy --only database,firestore:rules
```

9. Start the web app: `npm run dev`.

Firebase Web App values use the `VITE_FIREBASE_*` names in `.env.example`. Copy the exact Realtime Database URL from Firebase Console. Keep `.env.local` and service-account JSON outside Git.

## Puzzle library

`src/features/levels/assets/puzzles/` contains the bundled puzzle images. Add images there and rebuild, or paste a public HTTPS image URL in Studio. Firebase stores editable titles, descriptions, image URLs, difficulty, piece count, visibility, lock state, rotation, and completion requirements.

Puzzle geometry creates six complementary edge profiles. A canvas crops one source image for all pieces. Generation yields in batches; viewport queries draw visible pieces only. Pointer locks and piece changes use per-piece Realtime Database paths. The rules allow up to 5,000 pieces per level.

## Firebase layout

- `users/{uid}` stores editable profile fields.
- `levels/{levelId}` stores editable settings for the eight bundled levels and any custom levels.
- `rooms/{roomId}` stores room metadata, members, game timing, piece state, targets, and chat.
- `roomCodes/{code}` maps a share code to a room.
- `users/{uid}/completions/{roomId_sessionId}` stores personal progress.

Rules deny root access by default. Room hosts control settings and game state. Firebase transactions reserve piece locks. Personal completions, achievements, and XP are client-derived and can be forged, so they are unsuitable for leaderboards.

`functions/` is legacy source for local reference. Keep it undeployed on Spark; never run `firebase deploy --only functions`. The app runs without Functions or Cloud Storage.

## Audio

The app synthesizes soft background tones and placement effects with the Web Audio API. Music and effect volumes are separate and saved per browser.
