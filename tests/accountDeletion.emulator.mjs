import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { createUserWithEmailAndPassword, connectAuthEmulator, deleteUser, getAuth, signInAnonymously } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase, get, goOffline, ref, remove, set, update } from 'firebase/database'
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc, terminate } from 'firebase/firestore'
import { sharedLevelRoomId } from '../src/features/rooms/utils/sharedTable.js'

const projectId = 'demo-jigsawmult'
const apps = []
const databases = []
const firestores = []

function client(name) {
  const app = initializeApp({
    apiKey: 'demo-key',
    authDomain: `${projectId}.firebaseapp.com`,
    projectId,
    appId: `demo-${name}`,
    databaseURL: `https://${projectId}-default-rtdb.firebaseio.com`,
  }, name)
  apps.push(app)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9199', { disableWarnings: true })
  const database = getDatabase(app)
  connectDatabaseEmulator(database, '127.0.0.1', 9100)
  databases.push(database)
  const firestore = getFirestore(app)
  connectFirestoreEmulator(firestore, '127.0.0.1', 8180)
  firestores.push(firestore)
  return { auth, database, firestore }
}

async function expectDenied(operation) {
  await assert.rejects(operation, /permission-denied|permission_denied|PERMISSION_DENIED/i)
}

try {
  const owner = client('owner')
  const stranger = client('stranger')
  const guest = client('guest')
  const ownerUser = (await createUserWithEmailAndPassword(owner.auth, 'owner@example.test', 'test-password-123')).user
  const strangerUser = (await createUserWithEmailAndPassword(stranger.auth, 'stranger@example.test', 'test-password-123')).user
  const guestUser = (await signInAnonymously(guest.auth)).user

  const profile = doc(owner.firestore, 'users', ownerUser.uid)
  const completion = doc(owner.firestore, 'users', ownerUser.uid, 'completions', 'room_session')
  await setDoc(profile, { uid: ownerUser.uid, displayName: 'Owner' })
  await setDoc(completion, {
    uid: ownerUser.uid, levelId: 'level-01', pieceCount: 12, piecesPlaced: 12,
    totalTime: 24, completedAt: Date.now(), playerCount: 1, achievements: [],
  })
  await set(ref(owner.database, 'tableCodes/ABCDEF'), ownerUser.uid)
  await set(ref(owner.database, `userTables/${ownerUser.uid}/ownedCodes/ABCDEF`), true)
  await set(ref(owner.database, `userTables/${ownerUser.uid}/joinedCodes/ABCDEF`), true)
  await set(ref(owner.database, `userTables/${ownerUser.uid}/ownCode`), 'ABCDEF')
  const roomId = sharedLevelRoomId('ABCDEF', 'level-01')
  await set(ref(owner.database, `rooms/${roomId}/meta`), {
    roomCode: 'ABCDEF', tableCode: 'ABCDEF', ownerId: ownerUser.uid,
    hostId: ownerUser.uid, levelId: 'level-01', status: 'waiting',
    isPublic: false, permanent: true, createdAt: Date.now(), updatedAt: Date.now(),
  })

  await expectDenied(remove(ref(stranger.database, 'tableCodes/ABCDEF')))
  await expectDenied(remove(ref(stranger.database, `userTables/${ownerUser.uid}`)))
  await expectDenied(deleteDoc(doc(stranger.firestore, 'users', ownerUser.uid)))
  await expectDenied(deleteDoc(doc(stranger.firestore, 'users', ownerUser.uid, 'completions', 'room_session')))
  const historyRef = ref(stranger.database, 'tableHistory/ABCDEF/room_session')
  const history = { id: 'room_session', roomId, levelId: 'level-01', totalTime: 24, completedAt: Date.now() }
  await expectDenied(set(historyRef, history))
  await set(ref(stranger.database, `roomJoinAttempts/${strangerUser.uid}`), { code: 'ABCDEF', attemptedAt: Date.now() })
  await set(ref(stranger.database, `rooms/${roomId}/players/${strangerUser.uid}`), {
    uid: strangerUser.uid, displayName: 'Player', joinedAt: Date.now(), lastSeenAt: Date.now(),
  })
  await set(historyRef, history)
  await expectDenied(set(historyRef, { ...history, totalTime: 1 }))

  // Mirrors deleteTable: remove only existing rooms before their table code.
  await update(ref(owner.database), {
    [`rooms/${roomId}`]: null,
    'tableState/ABCDEF': null,
    'tableHistory/ABCDEF': null,
    [`userTables/${ownerUser.uid}/ownedCodes/ABCDEF`]: null,
    [`userTables/${ownerUser.uid}/joinedCodes/ABCDEF`]: null,
    [`userTables/${ownerUser.uid}/ownCode`]: null,
  })
  await remove(ref(owner.database, 'tableCodes/ABCDEF'))
  await remove(ref(owner.database, `userTables/${ownerUser.uid}`))
  await deleteDoc(completion)
  await deleteDoc(profile)
  assert.equal((await get(ref(owner.database, 'tableCodes/ABCDEF'))).exists(), false)
  assert.equal((await get(ref(owner.database, `rooms/${roomId}/meta`))).exists(), false)
  assert.equal((await getDoc(profile)).exists(), false)
  await deleteUser(ownerUser)

  const guestProfile = doc(guest.firestore, 'users', guestUser.uid)
  await setDoc(guestProfile, { uid: guestUser.uid, displayName: 'Guest' })
  await deleteDoc(guestProfile)
  await deleteUser(guestUser)
  console.log('Account deletion emulator checks passed: owner cleanup, guest cleanup, cross-user denial.')
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  databases.forEach(goOffline)
  await Promise.all(firestores.map(terminate))
  await Promise.all(apps.map(deleteApp))
}
process.exit(process.exitCode || 0)
