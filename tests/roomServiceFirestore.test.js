import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getUserCompletions, recordCompletion } from '../src/features/rooms/services/roomService.js'

const mocks = vi.hoisted(() => {
  const firestore = { name: 'test-firestore' }
  const firestoreSdk = {
    collection: vi.fn((...parts) => parts),
    doc: vi.fn((...parts) => parts),
    getDocs: vi.fn(),
    setDoc: vi.fn(),
    firestore,
  }
  return { firestore, firestoreSdk, loadFirestore: vi.fn(), memory: new Map(), remote: true }
})

vi.mock('firebase/database', () => ({
  get: vi.fn(),
  onChildAdded: vi.fn(),
  onChildChanged: vi.fn(),
  onChildRemoved: vi.fn(),
  onDisconnect: vi.fn(),
  onValue: vi.fn(),
  push: vi.fn(),
  ref: vi.fn((...parts) => parts),
  remove: vi.fn(),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
}))

vi.mock('../src/shared/services/firebase', () => ({ database: {} }))
vi.mock('../src/shared/services/firebaseFirestore.js', () => ({ loadFirestore: mocks.loadFirestore }))
vi.mock('../src/shared/services/persistenceAdapter', () => ({
  persistence: {
    get isRemote() { return mocks.remote },
    getItem: (key) => mocks.memory.get(key) || '[]',
    setItem: (key, value) => mocks.memory.set(key, value),
    removeItem: (key) => mocks.memory.delete(key),
  },
}))

beforeEach(() => {
  mocks.remote = true
  mocks.memory.clear()
  vi.clearAllMocks()
  mocks.loadFirestore.mockResolvedValue(mocks.firestoreSdk)
  mocks.firestoreSdk.getDocs.mockResolvedValue({ docs: [] })
  mocks.firestoreSdk.setDoc.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

test('reads completion records from the existing user path', async () => {
  mocks.firestoreSdk.getDocs.mockResolvedValue({
    docs: [{
      id: 'room-1_session-7',
      data: () => ({
        uid: 'user-1', levelId: 'level-2', pieceCount: 20, piecesPlaced: 7,
        totalTime: 500, completedAt: 1700000000000, playerCount: 2,
      }),
    }],
  })

  const completions = await getUserCompletions('user-1')

  expect(mocks.firestoreSdk.collection).toHaveBeenCalledWith(
    mocks.firestore, 'users', 'user-1', 'completions',
  )
  expect(completions).toMatchObject([{
    id: 'room-1_session-7', uid: 'user-1', levelId: 'level-2',
    piecesPlaced: 7, pieceCount: 20, totalTime: 500,
  }])
})

test('writes completion records to the existing user path', async () => {
  const completedAt = 1700000000000
  vi.spyOn(Date, 'now').mockReturnValue(completedAt)

  const result = await recordCompletion({
    roomId: 'room-1', sessionId: 'session-7', levelId: 'level-2',
    players: [{ uid: 'user-1' }, { uid: 'user-2' }], totalTime: 500,
    placedCount: 20, contributionCounts: { 'user-1': 7 }, uid: 'user-1',
  })

  expect(mocks.firestoreSdk.doc).toHaveBeenCalledWith(
    mocks.firestore, 'users', 'user-1', 'completions', 'room-1_session-7',
  )
  expect(mocks.firestoreSdk.setDoc).toHaveBeenCalledWith(
    [mocks.firestore, 'users', 'user-1', 'completions', 'room-1_session-7'],
    {
      uid: 'user-1', levelId: 'level-2', pieceCount: 20, piecesPlaced: 7,
      totalTime: 500, completedAt, playerCount: 2,
      achievements: ['first-table', 'team-player'],
    },
  )
  expect(result).toEqual({ saved: true, achievements: ['first-table', 'team-player'] })
})

test('falls back to local completion records when Firestore load fails', async () => {
  mocks.loadFirestore.mockRejectedValue(new Error('offline'))
  mocks.memory.set('jigsawmult-demo-completions', JSON.stringify([{
    id: 'local-session', levelId: 'level-3', participants: ['user-1'],
    contributions: [{ uid: 'user-1', piecesPlaced: 4 }], placedCount: 10,
    totalTime: 90, completedAt: 1700000000000,
  }]))

  const completions = await getUserCompletions('user-1')

  expect(completions).toMatchObject([{ id: 'local-session', piecesPlaced: 4 }])
  expect(mocks.loadFirestore).toHaveBeenCalledOnce()
  expect(mocks.firestoreSdk.getDocs).not.toHaveBeenCalled()
})
