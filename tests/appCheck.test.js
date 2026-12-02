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

test('initializes reCAPTCHA v3 before service access and supports a dev debug token', () => {
  const app = { name: 'default' }

  const result = initializeFirebaseAppCheck(app, 'public-site-key', 'true', true)

  expect(result).toEqual({ initialized: true })
  expect(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN).toBe(true)
  expect(mocks.initializeAppCheck).toHaveBeenCalledWith(app, {
    provider: expect.objectContaining({ siteKey: 'public-site-key' }),
    isTokenAutoRefreshEnabled: true,
  })
})

test('does not initialize App Check without a Firebase app and site key', () => {
  expect(initializeFirebaseAppCheck(null, 'public-site-key', '', true)).toBeNull()
  expect(initializeFirebaseAppCheck({ name: 'default' }, '', 'debug-token', true)).toBeNull()
  expect(mocks.initializeAppCheck).not.toHaveBeenCalled()
})

test('does not enable a local debug token in production', () => {
  initializeFirebaseAppCheck({ name: 'default' }, 'public-site-key', 'debug-token', false)

  expect(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN).toBeUndefined()
})
