import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  initializeAppCheck: vi.fn(() => ({ initialized: true })),
}))

vi.mock('firebase/app-check', () => ({
  initializeAppCheck: mocks.initializeAppCheck,
  ReCaptchaV3Provider: class ReCaptchaV3Provider {
    constructor(siteKey) { this.siteKey = siteKey }
  },
}))

import { initializeFirebaseAppCheck } from '../src/shared/services/appCheck.js'

let previousDebugToken

beforeEach(() => {
  previousDebugToken = globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN
  delete globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN
  mocks.initializeAppCheck.mockClear()
})

afterEach(() => {
  if (previousDebugToken === undefined) delete globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN
  else globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = previousDebugToken
})

test('keeps App Check disabled for all environments', () => {
  expect(initializeFirebaseAppCheck({ name: 'default' }, 'public-site-key', 'debug-token', true)).toBeNull()
  expect(initializeFirebaseAppCheck({ name: 'default' }, 'public-site-key', 'debug-token', false)).toBeNull()
  expect(initializeFirebaseAppCheck(null, 'public-site-key', '', true)).toBeNull()
  expect(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN).toBeUndefined()
  expect(mocks.initializeAppCheck).not.toHaveBeenCalled()
})
