import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  auth: { currentUser: null },
  credential: vi.fn((email, password) => ({ email, password })),
  reauthenticateWithCredential: vi.fn(),
  reauthenticateWithPopup: vi.fn(),
  deleteUser: vi.fn(),
  get: vi.fn(),
  ref: vi.fn((...parts) => parts),
  remove: vi.fn(),
  collection: vi.fn((...parts) => parts),
  deleteDoc: vi.fn(),
  doc: vi.fn((...parts) => parts),
  getDocs: vi.fn(),
  serverTimestamp: vi.fn(),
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
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: mocks.deleteUser,
  EmailAuthProvider: { credential: mocks.credential },
  getIdTokenResult: vi.fn(),
  GoogleAuthProvider: class GoogleAuthProvider {},
  reauthenticateWithCredential: mocks.reauthenticateWithCredential,
  reauthenticateWithPopup: mocks.reauthenticateWithPopup,
  sendPasswordResetEmail: vi.fn(),
  signInAnonymously: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}))

vi.mock('firebase/database', () => ({ get: mocks.get, ref: mocks.ref, remove: mocks.remove }))
vi.mock('../src/shared/services/firebase', () => ({
  auth: mocks.auth,
  database: {},
  firebaseReady: true,
}))
vi.mock('../src/shared/services/firebaseFirestore.js', () => ({ loadFirestore: mocks.loadFirestore }))
vi.mock('../src/features/rooms/services/roomService', () => ({ deleteTable: vi.fn() }))
vi.mock('../src/features/levels/data/localLevels', () => ({ getLocalLevels: () => [] }))

import { deleteCurrentAccount } from '../src/features/auth/services/authService.js'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.currentUser = {
    uid: 'user-1',
    email: 'person@example.com',
    isAnonymous: false,
    metadata: { lastSignInTime: new Date().toISOString() },
    providerData: [{ providerId: 'password' }],
  }
  mocks.reauthenticateWithCredential.mockRejectedValue(Object.assign(new Error('bad password'), {
    code: 'auth/invalid-credential',
  }))
  mocks.get.mockResolvedValue({ exists: () => false, val: () => null })
  mocks.getDocs.mockResolvedValue({ docs: [] })
  mocks.loadFirestore.mockResolvedValue(mocks.firestoreSdk)
})

test('does not delete account data when password reauthentication fails', async () => {
  await expect(deleteCurrentAccount({ password: 'wrong-password' }))
    .rejects.toThrow('That password did not match. Your data was not deleted.')

  expect(mocks.reauthenticateWithCredential).toHaveBeenCalledOnce()
  expect(mocks.loadFirestore).not.toHaveBeenCalled()
  expect(mocks.getDocs).not.toHaveBeenCalled()
  expect(mocks.deleteDoc).not.toHaveBeenCalled()
  expect(mocks.remove).not.toHaveBeenCalled()
  expect(mocks.deleteUser).not.toHaveBeenCalled()
})

test('loads Firestore after reauthentication and before account cleanup', async () => {
  mocks.reauthenticateWithCredential.mockResolvedValue(undefined)

  await deleteCurrentAccount({ password: 'correct-password' })

  expect(mocks.reauthenticateWithCredential).toHaveBeenCalledOnce()
  expect(mocks.loadFirestore).toHaveBeenCalledOnce()
  expect(mocks.reauthenticateWithCredential.mock.invocationCallOrder[0])
    .toBeLessThan(mocks.loadFirestore.mock.invocationCallOrder[0])
  expect(mocks.loadFirestore.mock.invocationCallOrder[0])
    .toBeLessThan(mocks.get.mock.invocationCallOrder[0])
  expect(mocks.deleteDoc).toHaveBeenCalledWith([mocks.firestoreSdk.firestore, 'users', 'user-1'])
  expect(mocks.deleteUser).toHaveBeenCalledOnce()
})
