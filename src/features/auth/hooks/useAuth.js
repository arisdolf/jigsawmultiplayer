import { useCallback, useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, firebaseReady } from '../../../shared/services/firebase'
import {
  hasAdminClaim,
  deleteCurrentAccount,
  loginAsGuest,
  loginWithEmail,
  loginWithGoogle,
  logout,
  registerWithEmail,
  renameUser,
  sendPasswordReset,
} from '../services/authService'

const LOCAL_USER_KEY = 'jigsawmult-local-user'

function localUser() {
  try {
    return JSON.parse(sessionStorage.getItem(LOCAL_USER_KEY) || 'null')
  } catch {
    return null
  }
}

function userSnapshot(nextUser) {
  return Object.assign(Object.create(Object.getPrototypeOf(nextUser)), nextUser)
}

export function useAuth() {
  const [user, setUser] = useState(() => firebaseReady ? null : localUser())
  const [isAdmin, setIsAdmin] = useState(!firebaseReady && Boolean(import.meta.env.DEV))
  const [loading, setLoading] = useState(firebaseReady)

  useEffect(() => {
    if (!firebaseReady) return undefined

    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser)
      setLoading(false)
      if (!nextUser) {
        setIsAdmin(false)
        return
      }
      try {
        setIsAdmin(await hasAdminClaim(nextUser))
      } catch {
        setIsAdmin(false)
      }
    })
  }, [])

  const guest = useCallback(async (displayName = 'Puzzle Pal') => {
    if (firebaseReady) {
      return loginAsGuest(displayName)
    }
    const nextUser = {
      uid: `local-${crypto.randomUUID()}`,
      displayName: displayName.trim() || 'Puzzle Pal',
      photoURL: null,
      isGuest: true,
    }
    sessionStorage.setItem(LOCAL_USER_KEY, JSON.stringify(nextUser))
    setUser(nextUser)
    return nextUser
  }, [])

  const register = useCallback(async (values) => {
    if (!firebaseReady) throw new Error('Connect Firebase to create an online account.')
    const nextUser = await registerWithEmail(values)
    setUser(userSnapshot(nextUser))
    return nextUser
  }, [])

  const login = useCallback(async (values) => {
    if (!firebaseReady) throw new Error('Connect Firebase to sign in online.')
    const nextUser = await loginWithEmail(values)
    setUser(userSnapshot(nextUser))
    return nextUser
  }, [])

  const google = useCallback(async () => {
    if (!firebaseReady) throw new Error('Connect Firebase to use Google sign-in.')
    const nextUser = await loginWithGoogle()
    setUser(userSnapshot(nextUser))
    return nextUser
  }, [])

  const resetPassword = useCallback(async (email) => {
    if (!firebaseReady) throw new Error('Connect Firebase to reset an online account password.')
    await sendPasswordReset(email)
  }, [])

  const deleteAccount = useCallback(async (options) => {
    await deleteCurrentAccount(options)
    setUser(null)
    setIsAdmin(false)
  }, [])

  const signOut = useCallback(async () => {
    await logout()
    setUser(null)
    setIsAdmin(Boolean(import.meta.env.DEV && !firebaseReady))
  }, [])

  const rename = useCallback(async (displayName) => {
    if (!displayName.trim()) throw new Error('Enter a display name.')
    if (firebaseReady) {
      await renameUser(user, displayName.trim())
      setUser(Object.assign(Object.create(Object.getPrototypeOf(user)), user, { displayName: displayName.trim() }))
      return
    }
    const nextUser = { ...user, displayName: displayName.trim() }
    sessionStorage.setItem(LOCAL_USER_KEY, JSON.stringify(nextUser))
    setUser(nextUser)
  }, [user])

  return { user, isAdmin, loading, firebaseReady, guest, register, login, google, resetPassword, deleteAccount, signOut, rename }
}

