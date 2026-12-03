import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  app: { name: 'test-app' },
  collection: vi.fn((...parts) => parts),
  deleteDoc: vi.fn(),
  doc: vi.fn((...parts) => parts),
  firestoreModuleLoads: 0,
  getDocs: vi.fn(),
  getDoc: vi.fn(),
  getFirestore: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(),
  setDoc: vi.fn(),
  unusedSdkExport: vi.fn(),
}))

beforeEach(() => {
  vi.resetModules()
  mocks.app = { name: 'test-app' }
  mocks.collection.mockClear()
  mocks.doc.mockClear()
  mocks.firestoreModuleLoads = 0
  mocks.getFirestore.mockReset()
  vi.doMock('../src/shared/services/firebase.js', () => ({ app: mocks.app }))
  vi.doMock('firebase/firestore', () => {
    mocks.firestoreModuleLoads += 1
    return {
      collection: mocks.collection,
      deleteDoc: mocks.deleteDoc,
      doc: mocks.doc,
      getDocs: mocks.getDocs,
      getDoc: mocks.getDoc,
      getFirestore: mocks.getFirestore,
      orderBy: mocks.orderBy,
      query: mocks.query,
      serverTimestamp: mocks.serverTimestamp,
      setDoc: mocks.setDoc,
      unusedSdkExport: mocks.unusedSdkExport,
    }
  })
})

test('returns null without Firebase app', async () => {
  mocks.app = null
  const { loadFirestore } = await import('../src/shared/services/firebaseFirestore.js')

  await expect(loadFirestore()).resolves.toBeNull()
  expect(mocks.firestoreModuleLoads).toBe(0)
  expect(mocks.getFirestore).not.toHaveBeenCalled()
})

test('loads and memoizes the Firestore client', async () => {
  const firestore = { name: 'test-firestore' }
  mocks.getFirestore.mockReturnValue(firestore)
  const { loadFirestore } = await import('../src/shared/services/firebaseFirestore.js')

  const first = await loadFirestore()
  const second = await loadFirestore()

  expect(first).toMatchObject({ collection: mocks.collection, doc: mocks.doc, firestore })
  expect(second).toBe(first)
  expect(mocks.firestoreModuleLoads).toBe(1)
  expect(mocks.getFirestore).toHaveBeenCalledTimes(1)
  expect(mocks.getFirestore).toHaveBeenCalledWith(mocks.app)
})

test('exposes only the Firestore exports used by services', async () => {
  mocks.getFirestore.mockReturnValue({ name: 'test-firestore' })
  const { loadFirestore } = await import('../src/shared/services/firebaseFirestore.js')

  const firestoreApi = await loadFirestore()

  expect(Object.keys(firestoreApi).sort()).toEqual([
    'collection',
    'deleteDoc',
    'doc',
    'firestore',
    'getDoc',
    'getDocs',
    'orderBy',
    'query',
    'serverTimestamp',
    'setDoc',
  ])
})

test('shares an in-flight Firestore load', async () => {
  const firestore = { name: 'test-firestore' }
  mocks.getFirestore.mockReturnValue(firestore)
  const { loadFirestore } = await import('../src/shared/services/firebaseFirestore.js')

  const [first, second] = await Promise.all([loadFirestore(), loadFirestore()])

  expect(second).toBe(first)
  expect(mocks.getFirestore).toHaveBeenCalledTimes(1)
})

test('retries after a failed Firestore load', async () => {
  const firestore = { name: 'test-firestore' }
  mocks.getFirestore
    .mockImplementationOnce(() => { throw new Error('Firestore client creation failed') })
    .mockReturnValueOnce(firestore)
  const { loadFirestore } = await import('../src/shared/services/firebaseFirestore.js')

  await expect(loadFirestore()).rejects.toThrow('Firestore client creation failed')
  await expect(loadFirestore()).resolves.toMatchObject({ firestore })

  expect(mocks.getFirestore).toHaveBeenCalledTimes(2)
})
