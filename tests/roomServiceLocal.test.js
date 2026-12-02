import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  database: {},
  memory: new Map(),
  remote: false,
}))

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

vi.mock('../src/shared/services/firebase', () => ({ database: state.database }))
vi.mock('../src/shared/services/firebaseFirestore.js', () => ({ loadFirestore: vi.fn() }))
vi.mock('../src/shared/services/persistenceAdapter', () => ({
  persistence: {
    get isRemote() { return state.remote },
    getItem: (key) => state.memory.get(key) ?? null,
    setItem: (key, value) => state.memory.set(key, value),
    removeItem: (key) => state.memory.delete(key),
  },
}))

let roomService

beforeEach(async () => {
  vi.resetModules()
  state.remote = false
  state.memory.clear()
  vi.stubGlobal('window', {})
  roomService = await import('../src/features/rooms/services/roomService.js')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test('persists a local solo room and emits an initial snapshot', async () => {
  const user = { uid: 'guest-owner', isAnonymous: true }
  const room = await roomService.createRoom({ user, displayName: 'Puzzle Pal', levelId: 'level-1' })
  const events = []

  const unsubscribe = roomService.subscribeRoom(room.id, (event) => events.push(event))

  expect(room.id).toMatch(/^local-/)
  expect(room.meta).toMatchObject({ hostId: user.uid, multiplayerEnabled: false, levelId: 'level-1' })
  expect(JSON.parse(state.memory.get('jigsawmult-demo-rooms'))[room.id]).toEqual(room)
  expect(events).toHaveLength(1)
  expect(events[0]).toMatchObject({ type: 'snapshot', room })

  unsubscribe()
})

test('allows only the owner guest to resume a private local room', async () => {
  const owner = { uid: 'guest-owner', isAnonymous: true }
  const room = await roomService.createRoom({ user: owner, levelId: 'level-1' })

  await expect(roomService.joinRoom({ code: room.meta.roomCode, user: { uid: 'guest-other', isAnonymous: true }, resumeOwned: true }))
    .rejects.toThrow('Sign in with an account to join multiplayer. Guests can reopen only their own solo room.')

  await expect(roomService.joinRoom({ code: room.meta.roomCode, user: owner, resumeOwned: true }))
    .resolves.toMatchObject({ id: room.id, players: { [owner.uid]: { uid: owner.uid } } })
})

test('creates and lists local table codes for an account', async () => {
  const user = { uid: 'account-1', isAnonymous: false }

  const code = await roomService.createNewTable(user)
  const codes = await roomService.getUserTableCodes(user)
  const details = await roomService.getUserTableDetails(user)

  expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
  expect(codes).toContain(code)
  expect(details).toContainEqual({ code, owned: true, activeLevelId: null, updatedAt: null })
})

test('keeps the local room cache map private', async () => {
  const store = await import('../src/features/rooms/services/localRoomStore.js')
  const room = { id: 'local-cache-test', meta: { roomCode: 'ABC123' } }

  expect(store.loadLocalRooms).toBeUndefined()
  store.setLocalRoom(room.id, room)
  expect(store.getLocalRoom(room.id)).toBe(room)
  expect(store.getLocalRoom(room.id)).not.toBeInstanceOf(Map)
  expect(store.findLocalRoomByRoomCode('ABC123')).toBe(room)
  store.deleteLocalRooms([room.id])
  expect(store.getLocalRoom(room.id)).toBeUndefined()
})
