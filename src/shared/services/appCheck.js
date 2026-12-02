import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'

export function initializeFirebaseAppCheck(app, siteKey, debugToken, isDevelopment) {
  const normalizedSiteKey = String(siteKey || '').trim()
  if (!app || !normalizedSiteKey) return null

  const normalizedDebugToken = String(debugToken || '').trim()
  if (isDevelopment && normalizedDebugToken) {
    globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = normalizedDebugToken === 'true'
      ? true
      : normalizedDebugToken
  }

  return initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(normalizedSiteKey),
    isTokenAutoRefreshEnabled: true,
  })
}
