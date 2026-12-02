const errorText = {
  'auth/email-already-in-use': 'That email already has an account. Try signing in.',
  'auth/credential-already-in-use': 'That sign-in is already linked to another account. Try another email or Google account.',
  'auth/account-exists-with-different-credential': 'That email uses another sign-in method. Use the method already linked to that account.',
  'auth/invalid-credential': 'Email or password did not match. Try again.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Use a password with at least six characters.',
  'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
  'auth/unauthorized-domain': 'Add this app domain in Firebase Authentication settings.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment, then try again.',
}

export function readableError(error, hasGuestAccount = false) {
  if (hasGuestAccount && [
    'auth/email-already-in-use',
    'auth/credential-already-in-use',
    'auth/account-exists-with-different-credential',
  ].includes(error?.code)) {
    return 'That sign-in belongs to another account. Your guest session stays active and its progress remains under this UID. Use another email or Google account to keep it. Switching to the existing account will not merge guest progress.'
  }
  return errorText[error?.code] || error?.message || 'Could not sign in. Try again.'
}
