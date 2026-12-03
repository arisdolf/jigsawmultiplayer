# JigsawMult

JigsawMult is a cozy jigsaw puzzle game for solo play and shared tables. Players can browse the curated puzzle library, build a world by completing puzzles, or join focused game modes. The app uses React, Vite, Firebase, and Lucide icons.

## Features

### Puzzle Library and board

- Browse the puzzles selected for the project, search by title, and filter by difficulty.
- Open each puzzle from a picture card with its title, piece count, and difficulty.
- Play on a canvas with mouse, touch, or keyboard controls. Drag pieces, pan and zoom the board, rotate pieces when enabled, and use the reference image.
- Large puzzles add edge filtering, minimap, gather, and hint tools.
- Add bundled puzzle artwork in `src/features/levels/assets/puzzles/` and define each level in `src/features/levels/data/levelCatalog.js`. The catalog controls which bundled levels appear.

### Home and progression

- The home page opens World Builder, a career map that unlocks puzzle stops as players complete them.
- Your Puzzle Library links to the curated collection.
- Progress, achievements, and recent puzzle completions appear in player profiles.

### Game modes

- **Race:** Invite up to eight signed-in players. Each player solves the same puzzle on a private board, with shared progress and a winner.
- **Circle Puzzle:** Solve a round jigsaw made from curved, interlocking pieces.
- **Time Rush:** Finish before the timer expires. The time estimate uses 20 seconds per piece plus five minutes.
- **Memory:** Study and solve with the picture visible for two minutes, then continue from memory.
- **Endless:** Solve picture regions in sequence to reveal the full image. An admin can set the crop order in the Endless editor.
- **Chaos:** Loose pieces shuffle and rotate after a warning. Placed pieces stay in place.
- **World Builder:** Restore the map one puzzle at a time.

The puzzle board in each mode uses the same canvas controls as the library board. Mode rules stay active while the player solves.

### Shared tables

- Create private puzzle rooms and invite friends with a room code.
- Shared tables sync placed pieces and include room chat.
- Race supports up to eight players. Our Table supports two players.

## Run locally

Use Node.js 22 or newer.

```powershell
npm install
npm run dev
```

Without Firebase configuration, the app can use bundled levels and local browser storage. Cloud accounts, cross-device tables, and remote progress need Firebase configuration.

## Firebase configuration

1. Copy `.env.example` to `.env.local`.
2. Set the `VITE_FIREBASE_*` values from your Firebase Web App settings. Use the exact Realtime Database URL from Firebase Console.
3. Enable the sign-in providers your app uses in Firebase Authentication.
4. Create Firestore and Realtime Database for the Firebase project.
5. Sign in with Firebase CLI and select the intended project. The checked-in `staging` alias points to `jigsawmultiplayer-dd32c`.
6. Set the admin custom claim for the account that manages levels and Endless layouts.

App Check and reCAPTCHA are disabled. Do not add an App Check key to deploy this version.

## Verify and deploy

```powershell
npm run lint
npm test
npm run build
firebase deploy --project staging --only hosting,database,firestore:rules
```

The Firebase rules emulator suite can be run with:

```powershell
firebase emulators:exec --project demo-jigsawmult --only auth,database,firestore "node --test tests/rules.emulator.mjs"
```

Do not deploy Functions for this app. Keep `.env.local` and service-account files out of Git.