import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getDatabase } from 'firebase/database'
import { initializeFirebaseAppCheck } from './appCheck'
import { initAnalytics } from './analytics'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
}

export const firebaseReady = Boolean(
  config.apiKey &&
    config.authDomain &&
    config.projectId &&
    config.appId &&
    config.databaseURL,
)

export const app = firebaseReady ? (getApps().length ? getApp() : initializeApp(config)) : null
export const appCheck = app
  ? initializeFirebaseAppCheck(
    app,
    import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY,
    import.meta.env.DEV ? import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN : '',
    import.meta.env.DEV,
  )
  : null
if (app) void initAnalytics(app)

export const auth = app ? getAuth(app) : null
export const database = app ? getDatabase(app) : null
