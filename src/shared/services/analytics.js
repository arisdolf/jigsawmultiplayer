// Firebase Analytics – only active when VITE_FIREBASE_MEASUREMENT_ID is set
let _logEvent = null

export async function initAnalytics(app) {
  const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
  if (!measurementId) return
  try {
    const { getAnalytics, isSupported, logEvent } = await import('firebase/analytics')
    if (!(await isSupported())) return
    const analytics = getAnalytics(app)
    _logEvent = (name, params) => logEvent(analytics, name, params)
  } catch {
    // Analytics not supported
  }
}

export function trackEvent(name, params = {}) {
  _logEvent?.(name, params)
}
