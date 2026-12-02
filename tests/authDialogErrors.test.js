import { expect, test } from 'vitest'
import { readableError } from '../src/features/auth/utils/authErrorText.js'

test('guest credential conflicts explain that guest progress remains separate', () => {
  const message = readableError({ code: 'auth/credential-already-in-use' }, true)

  expect(message).toContain('Your guest session stays active')
  expect(message).toContain('Use another email or Google account to keep it')
  expect(message).toContain('will not merge guest progress')
})

test('signed-out credential conflicts keep the ordinary account guidance', () => {
  expect(readableError({ code: 'auth/email-already-in-use' })).toBe('That email already has an account. Try signing in.')
})
