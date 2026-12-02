# Phase 5: Guest account upgrade

Status: approved by the Phase 5 requirements; implementation in progress.

## Goal

Let a Firebase anonymous player add email/password or Google sign-in without changing Firebase UID, so existing completions and room data remain attached to the same account.

## Approaches

- **Link the current anonymous account (chosen):** call Firebase `linkWithCredential` for email/password and `linkWithPopup` for Google. This preserves the Firebase UID and matches the requested behavior.
- **Sign into an existing account and copy guest data:** rejected for this phase. It needs a data merge across Firestore and RTDB and can create duplicate or conflicting progress.
- **Create a second account and leave the guest behind:** rejected because it changes UID and strands guest progress.

## Conflict behavior

If a credential already belongs to another Firebase UID, leave the anonymous user signed in and keep the dialog open. Explain that the current guest progress remains on this guest account, another credential can be linked to preserve it, and signing into the existing account does not merge guest progress.

## Constraints

- Keep current Firebase email, Google, and anonymous providers; no paid services or new dependencies.
- Do not change visual design.
- Keep ordinary signed-out email and Google sign-in behavior unchanged.
