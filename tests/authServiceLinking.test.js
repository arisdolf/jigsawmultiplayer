import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  auth: { currentUser: null },
  credential: vi.fn((email, password) => ({ email, password })),
  createUserWithEmailAndPassword: vi.fn(),
  linkWithCredential: vi.fn(),
  linkWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  updateProfile: vi.fn(),
  collection: vi.fn((...parts) => parts),
  deleteDoc: vi.fn(),
  doc: vi.fn((...parts) => parts),
  getDocs: vi.fn(),
  serverTimestamp: vi.fn(() => 'server-time'),
  setDoc: vi.fn(),
  loadFirestore: vi.fn(),
  firestoreSdk: null,
}))

mocks.firestoreSdk = {
  collection: mocks.collection,
  deleteDoc: mocks.deleteDoc,
  doc: mocks.doc,
  getDocs: mocks.getDocs,
  serverTimestamp: mocks.serverTimestamp,
  setDoc: mocks.setDoc,
  firestore: {},
}

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: mocks.createUserWithEmailAndPassword,
  deleteUser: vi.fn(),
  EmailAuthProvider: { credential: mocks.credential },
  getIdTokenResult: vi.fn(),
  GoogleAuthProvider: class GoogleAuthProvider {},
  linkWithCredential: mocks.linkWithCredential,
  linkWithPopup: mocks.linkWithPopup,
  reauthenticateWithCredential: vi.fn(),
  reauthenticateWithPopup: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInAnonymously: vi.fn(),
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
  signInWithPopup: mocks.signInWithPopup,
  signOut: vi.fn(),
  updateProfile: mocks.updateProfile,
}))

vi.mock('firebase/database', () => ({ get: vi.fn(), ref: vi.fn(), remove: vi.fn() }))
vi.mock('../src/shared/services/firebase', () => ({
  auth: mocks.auth,
  database: {},
  firebaseReady: true,
}))
vi.mock('../src/shared/services/firebaseFirestore.js', () => ({ loadFirestore: mocks.loadFirestore }))
vi.mock('../src/features/rooms/services/roomService', () => ({ deleteTable: vi.fn(), SHARED_ROOM_ID: 'our-table' }))
vi.mock('../src/features/rooms/utils/sharedTable', () => ({ sharedLevelRoomId: vi.fn() }))
vi.mock('../src/features/levels/data/localLevels', () => ({ getLocalLevels: () => [] }))

import { loginWithEmail, loginWithGoogle, registerWithEmail } from '../src/features/auth/services/authService.js'

let guest
let linkedUser
let existingUser

beforeEach(() => {
  vi.clearAllMocks()
  guest = { uid: 'guest-1', displayName: 'Puzzle Pal', email: null, isAnonymous: true, providerData: [] }
  linkedUser = { ...guest, email: 'puzzle@example.com', isAnonymous: false }
  existingUser = { uid: 'existing-2', displayName: 'Riley', email: 'puzzle@example.com', isAnonymous: false, providerData: [] }
  mocks.auth.currentUser = guest
  mocks.linkWithCredential.mockResolvedValue({ user: linkedUser })
  mocks.linkWithPopup.mockResolvedValue({ user: linkedUser })
  mocks.createUserWithEmailAndPassword.mockResolvedValue({ user: existingUser })
  mocks.signInWithEmailAndPassword.mockResolvedValue({ user: existingUser })
  mocks.signInWithPopup.mockResolvedValue({ user: existingUser })
  mocks.updateProfile.mockResolvedValue(undefined)
  mocks.setDoc.mockResolvedValue(undefined)
  mocks.loadFirestore.mockResolvedValue(mocks.firestoreSdk)
})

test('email sign-in links the credential to the anonymous UID', async () => {
  const user = await loginWithEmail({ email: 'puzzle@example.com', password: 'secret123' })

  expect(user.uid).toBe('guest-1')
  expect(mocks.linkWithCredential).toHaveBeenCalledWith(guest, { email: 'puzzle@example.com', password: 'secret123' })
  expect(mocks.signInWithEmailAndPassword).not.toHaveBeenCalled()
  expect(mocks.loadFirestore).toHaveBeenCalledOnce()
})

test('email registration links the credential and applies the chosen display name', async () => {
  const user = await registerWithEmail({ email: 'puzzle@example.com', password: 'secret123', displayName: 'Riley' })

  expect(user.uid).toBe('guest-1')
  expect(mocks.linkWithCredential).toHaveBeenCalledOnce()
  expect(mocks.updateProfile).toHaveBeenCalledWith(linkedUser, { displayName: 'Riley' })
  expect(mocks.createUserWithEmailAndPassword).not.toHaveBeenCalled()
})

test('Google sign-in links to the anonymous account', async () => {
  const user = await loginWithGoogle()

  expect(user.uid).toBe('guest-1')
  expect(mocks.linkWithPopup).toHaveBeenCalledOnce()
  expect(mocks.linkWithPopup.mock.calls[0][0]).toBe(guest)
  expect(mocks.signInWithPopup).not.toHaveBeenCalled()
  expect(mocks.loadFirestore).toHaveBeenCalledOnce()
})

test('credential conflicts leave the current guest active', async () => {
  const conflict = Object.assign(new Error('already in use'), { code: 'auth/credential-already-in-use' })
  mocks.linkWithCredential.mockRejectedValue(conflict)

  await expect(loginWithEmail({ email: 'puzzle@example.com', password: 'secret123' })).rejects.toBe(conflict)

  expect(mocks.auth.currentUser).toBe(guest)
  expect(mocks.signInWithEmailAndPassword).not.toHaveBeenCalled()
  expect(mocks.loadFirestore).not.toHaveBeenCalled()
})
