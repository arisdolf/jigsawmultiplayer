import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getIdTokenResult,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { get, ref, remove } from 'firebase/database'
import { auth, database, firebaseReady } from '../../../shared/services/firebase'
import { loadFirestore } from '../../../shared/services/firebaseFirestore.js'
import { deleteTable, SHARED_ROOM_ID } from '../../rooms/services/roomService'
import { sharedLevelRoomId } from '../../rooms/utils/sharedTable'
import { getLocalLevels } from '../../levels/data/localLevels'

const googleProvider = new GoogleAuthProvider()

async function reauthenticateForDeletion(user, password) {
  if (user.isAnonymous) {
    const lastSignIn = Date.parse(user.metadata.lastSignInTime || '')
    if (!Number.isFinite(lastSignIn) || Date.now() - lastSignIn > 5 * 60 * 1000) {
      throw new Error('Guest accounts cannot re-authenticate. Upgrade or sign in, then delete the account.')
    }
    return
  }
  const providers = user.providerData.map((provider) => provider.providerId)
  if (providers.includes('google.com')) {
    try {
      await reauthenticateWithPopup(user, googleProvider)
    } catch (error) {
      if (error.code === 'auth/popup-closed-by-user') {
        throw new Error('Google re-authentication was canceled. Your data was not deleted.', { cause: error })
      }
      throw error
    }
    return
  }
  if (providers.includes('password')) {
    if (!password) throw new Error('Enter your password to confirm account deletion.')
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
    } catch (error) {
      if (['auth/invalid-credential', 'auth/wrong-password'].includes(error.code)) {
        throw new Error('That password did not match. Your data was not deleted.', { cause: error })
      }
      throw error
    }
    return
  }
  throw new Error('This account provider cannot re-authenticate for deletion.')
}

function clearLocalAccountData(uid) {
  for (const key of ['jigsawmult-active-rooms', 'jigsawmult-room-visits']) {
    try {
      const records = JSON.parse(localStorage.getItem(key) || '{}')
      delete records[uid]
      localStorage.setItem(key, JSON.stringify(records))
    } catch { /* local storage may be unavailable */ }
  }
  try {
    const records = JSON.parse(localStorage.getItem('jigsawmult-demo-completions') || '[]')
    localStorage.setItem('jigsawmult-demo-completions', JSON.stringify(
      records.filter((record) => !record.participants?.includes(uid)),
    ))
  } catch { /* local storage may be unavailable */ }
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index)
      if (!key?.startsWith('jigsawmult-demo-shared-history-')) continue
      try {
        const records = JSON.parse(localStorage.getItem(key) || '[]')
        const remaining = records.map((record) => ({
          ...record,
          players: (record.players || []).filter((player) => player.uid !== uid),
        })).filter((record) => record.players.length)
        localStorage.setItem(key, JSON.stringify(remaining))
      } catch { /* leave unreadable local history untouched */ }
    }
  } catch { /* local storage may be unavailable */ }
  for (const key of [`jigsawmult-table-code:${uid}`, `jigsawmult-joined-tables:${uid}`]) {
    try { localStorage.removeItem(key) } catch { /* local storage may be unavailable */ }
  }
}

async function saveProfile(user, displayName = user.displayName || 'Puzzle Pal') {
  const firestoreSdk = await loadFirestore()
  if (!firestoreSdk) return
  const { doc, serverTimestamp, setDoc, firestore } = firestoreSdk
  await setDoc(
    doc(firestore, 'users', user.uid),
    {
      uid: user.uid,
      displayName,
      email: user.email || null,
      photoURL: user.photoURL || null,
      lastSeenAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true },
  )
}

async function linkEmailCredential(user, { email, password, displayName }) {
  const emailCredential = EmailAuthProvider.credential(email, password)
  const linkedUser = (await linkWithCredential(user, emailCredential)).user
  const nextDisplayName = displayName?.trim()
  if (nextDisplayName) await updateProfile(linkedUser, { displayName: nextDisplayName })
  await saveProfile(linkedUser, nextDisplayName || linkedUser.displayName || 'Puzzle Pal')
  return linkedUser
}

export async function registerWithEmail({ email, password, displayName }) {
  if (auth.currentUser?.isAnonymous) return linkEmailCredential(auth.currentUser, { email, password, displayName })
  const credential = await createUserWithEmailAndPassword(auth, email, password)
  await updateProfile(credential.user, { displayName })
  await saveProfile(credential.user, displayName)
  return credential.user
}

export async function loginWithEmail({ email, password }) {
  if (auth.currentUser?.isAnonymous) return linkEmailCredential(auth.currentUser, { email, password })
  const credential = await signInWithEmailAndPassword(auth, email, password)
  await saveProfile(credential.user)
  return credential.user
}

export async function sendPasswordReset(email) {
  if (!firebaseReady || !auth) throw new Error('Connect Firebase to reset an online account password.')
  await sendPasswordResetEmail(auth, email)
}

export async function deleteCurrentAccount({ password } = {}) {
  if (!firebaseReady || !auth?.currentUser) throw new Error('Sign in to an online account before deleting it.')
  const user = auth.currentUser
  await reauthenticateForDeletion(user, password)
  const firestoreSdk = await loadFirestore()
  if (!firestoreSdk) throw new Error('Firestore is unavailable for account cleanup.')
  const { collection, deleteDoc, doc, getDocs, firestore } = firestoreSdk
  const uid = user.uid
  if (!user.isAnonymous) {
    const tables = await get(ref(database, `userTables/${uid}`))
    const tableData = tables.val() || {}
    const ownedCodes = new Set(Object.keys(tableData.ownedCodes || {}))
    if (tableData.ownCode) ownedCodes.add(tableData.ownCode)
    const joinedCodes = new Set(Object.keys(tableData.joinedCodes || {}))
    const levels = await getDocs(collection(firestore, 'levels'))
    const levelIds = [...new Set([...getLocalLevels().map((level) => level.id), ...levels.docs.map((level) => level.id)])]
    for (const code of ownedCodes) await deleteTable(user, code, levelIds)
    for (const code of joinedCodes) {
      if (ownedCodes.has(code)) continue
      const activeLevel = await get(ref(database, `tableState/${code}/activeLevelId`)).catch(() => null)
      const joinedLevelIds = new Set([...levelIds, activeLevel?.val()].filter(Boolean))
      for (const levelId of joinedLevelIds) {
        const roomId = sharedLevelRoomId(code, levelId, SHARED_ROOM_ID)
        const meta = await get(ref(database, `rooms/${roomId}/meta`))
        if (!meta.exists()) continue
        await remove(ref(database, `rooms/${roomId}/chatThrottle/${uid}`))
        await remove(ref(database, `rooms/${roomId}/players/${uid}`))
      }
    }
    if (tables.exists()) await remove(ref(database, `userTables/${uid}`))

  }
  let activeRooms = {}
  try { activeRooms = JSON.parse(localStorage.getItem('jigsawmult-active-rooms') || '{}')[uid] || {} } catch { /* ignore unreadable local room list */ }
  for (const code of new Set(Object.values(activeRooms))) {
    if (typeof code !== 'string') continue
    const roomId = (await get(ref(database, `roomCodes/${code}`))).val()
    if (!roomId) continue
    const meta = await get(ref(database, `rooms/${roomId}/meta`))
    if (!meta.exists()) continue
    await remove(ref(database, `rooms/${roomId}/chatThrottle/${uid}`))
    await remove(ref(database, `rooms/${roomId}/players/${uid}`))
  }
  const completions = await getDocs(collection(firestore, 'users', uid, 'completions'))
  for (const completion of completions.docs) await deleteDoc(completion.ref)
  await deleteDoc(doc(firestore, 'users', uid))
  const joinAttempt = await get(ref(database, `roomJoinAttempts/${uid}`))
  if (joinAttempt.exists()) await remove(ref(database, `roomJoinAttempts/${uid}`))
  try {
    await deleteUser(user)
  } catch (error) {
    if (error.code === 'auth/requires-recent-login') {
      throw new Error('Firebase kept the account after cleanup. Sign in again, then retry account deletion.', { cause: error })
    }
    throw error
  }
  clearLocalAccountData(uid)
  try { localStorage.removeItem('jigsawmult-local-user') } catch { /* unavailable in restricted browser storage */ }
  try { sessionStorage.removeItem('jigsawmult-local-user') } catch { /* unavailable in restricted browser storage */ }
}

export async function loginWithGoogle() {
  const credential = auth.currentUser?.isAnonymous
    ? await linkWithPopup(auth.currentUser, googleProvider)
    : await signInWithPopup(auth, googleProvider)
  await saveProfile(credential.user)
  return credential.user
}

export async function loginAsGuest(displayName = 'Puzzle Pal') {
  if (!firebaseReady) return null
  const credential = await signInAnonymously(auth)
  await updateProfile(credential.user, { displayName })
  await saveProfile(credential.user, displayName)
  return credential.user
}

export async function renameUser(user, displayName) {
  await updateProfile(user, { displayName })
  await saveProfile(user, displayName)
  return { ...user, displayName }
}

export async function hasAdminClaim(user) {
  if (!firebaseReady || !user) return false
  const token = await getIdTokenResult(user, true)
  return token.claims.admin === true
}

export async function logout() {
  if (firebaseReady) await signOut(auth)
  localStorage.removeItem('jigsawmult-local-user')
sessionStorage.removeItem('jigsawmult-local-user')
}

