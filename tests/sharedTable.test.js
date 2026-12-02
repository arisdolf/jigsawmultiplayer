import { expect, test } from 'vitest'
import {
  canPlayMultiplayer,
  copyTextWithFallback,
  isSharedRoomId,
  normalizeTableCode,
  sharedLevelRoomId,
  sharedTableCodeFromRoomId,
} from '../src/features/rooms/utils/sharedTable.js'
import {
  canJoinRoom,
  canManageSharedRoom,
  isAccountAuth,
  reserveSharedSeat,
  resolveSharedLevelId,
  sharedHistoryId,
  sharedRoomId,
  startSharedGame,
} from '../functions/sharedTableLogic.js'

test('normalizes only six-character unambiguous table codes', () => {
  expect(normalizeTableCode(' ab2cd3 ')).toBe('AB2CD3')
  for (const value of ['', 'ABC12', 'ABC1234', 'AB0CD1', 'ABICD2', 'ABOCD2', 'ABC D2']) {
    expect(normalizeTableCode(value), value).toBe(null)
  }
})

test('allows multiplayer only for non-guest account users', () => {
  expect(canPlayMultiplayer({ uid: 'account-1' })).toBe(true)
  expect(canPlayMultiplayer({ uid: 'account-2', isAnonymous: false })).toBe(true)
  expect(canPlayMultiplayer(null)).toBe(false)
  expect(canPlayMultiplayer({})).toBe(false)
  expect(canPlayMultiplayer({ uid: 'guest-1', isAnonymous: true })).toBe(false)
  expect(canPlayMultiplayer({ uid: 'guest-2', isGuest: true })).toBe(false)
})

test('client and callable create the same stable per-level room ID', () => {
  const clientId = sharedLevelRoomId('ab2cd3', 'level-31')
  expect(clientId).toBe('our-table-AB2CD3-p-6c-65-76-65-6c-2d-33-31')
  expect(sharedRoomId('AB2CD3', 'level-31')).toBe(clientId)
  expect(sharedLevelRoomId('AB2CD3', 'level-31', 'custom-table')).toBe(sharedRoomId('AB2CD3', 'level-31', 'custom-table'))
})

test('table-code joins reopen the last active puzzle unless a link names a board', () => {
  expect(resolveSharedLevelId('level-4', 'level-1')).toBe('level-4')
  expect(resolveSharedLevelId('level-4', 'level-1', true)).toBe('level-1')
  expect(resolveSharedLevelId('', 'level-1')).toBe('level-1')
})

test('parses registered table codes and detects legacy and coded shared rooms', () => {
  const id = sharedLevelRoomId('AB2CD3', 'puzzle-4')
  expect(sharedTableCodeFromRoomId(id)).toBe('AB2CD3')
  expect(sharedTableCodeFromRoomId('our-table-p-4')).toBe(null)
  expect(isSharedRoomId(id)).toBe(true)
  expect(isSharedRoomId('our-table')).toBe(true)
  expect(isSharedRoomId('our-table-p-4')).toBe(true)
  expect(isSharedRoomId('other-room')).toBe(false)
})

test('accepts only authenticated non-anonymous Firebase accounts', () => {
  expect(isAccountAuth({ uid: 'u1', token: { firebase: { sign_in_provider: 'google.com' } } })).toBe(true)
  expect(isAccountAuth({ uid: 'u2', token: { firebase: { sign_in_provider: 'password' } } })).toBe(true)
  expect(isAccountAuth({ uid: 'u3', token: { firebase: { sign_in_provider: 'anonymous' } } })).toBe(false)
  expect(isAccountAuth(null)).toBe(false)
  expect(isAccountAuth({ token: { firebase: { sign_in_provider: 'google.com' } } })).toBe(false)
})

test('Firebase room listeners can read room members and member-scoped collections', async () => {
  const { readFileSync } = await import('node:fs')
  const rules = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8')).rules.rooms.$roomId
  const memberRead = "auth != null && root.child('rooms').child($roomId).child('players').child(auth.uid).exists()"
  expect(rules.players['.read']).toBe('auth != null')
  for (const collection of ['pieces', 'pieceTargets', 'chat']) {
    expect(rules[collection]['.read'], `${collection} collection read must be member-scoped`).toBe(memberRead)
  }
})

test('permits account joins and owner-only guest solo restores', () => {
  const account = { uid: 'account', token: { firebase: { sign_in_provider: 'google.com' } } }
  const guest = { uid: 'guest', token: { firebase: { sign_in_provider: 'anonymous' } } }
  const inviteRoom = { hostId: 'owner', multiplayerEnabled: true }
  const soloRoom = { hostId: 'guest', multiplayerEnabled: false }
  const accountSoloRoom = { hostId: 'account', multiplayerEnabled: false }
  expect(canJoinRoom({ auth: account, meta: inviteRoom, hostIsAccount: true })).toBe(true)
  expect(canJoinRoom({ auth: account, meta: inviteRoom, hostIsAccount: false })).toBe(false)
  expect(canJoinRoom({ auth: guest, meta: inviteRoom, resumeOwned: true })).toBe(false)
  expect(canJoinRoom({ auth: guest, meta: soloRoom, resumeOwned: true, players: { guest: {} } })).toBe(true)
  expect(canJoinRoom({ auth: guest, meta: soloRoom, resumeOwned: true, players: { guest: {}, other: {} } })).toBe(false)
  expect(canJoinRoom({ auth: account, meta: soloRoom })).toBe(false)
  expect(canJoinRoom({ auth: account, meta: soloRoom, resumeOwned: true })).toBe(false)
  expect(canJoinRoom({ auth: account, meta: accountSoloRoom, resumeOwned: true })).toBe(true)
  expect(canJoinRoom({ auth: account, meta: { hostId: 'owner' }, hostIsAccount: false })).toBe(false)
  expect(canJoinRoom({ auth: account, meta: { hostId: 'owner' }, hostIsAccount: true })).toBe(true)
})

test('only an account that joined a permanent board can manage it', () => {
  const member = { uid: 'member', token: { firebase: { sign_in_provider: 'password' } } }
  const guest = { uid: 'guest', token: { firebase: { sign_in_provider: 'anonymous' } } }
  const meta = { permanent: true, hostId: 'owner' }
  expect(canManageSharedRoom({ auth: member, meta, players: { member: {} } })).toBe(true)
  expect(canManageSharedRoom({ auth: member, meta, players: {} })).toBe(false)
  expect(canManageSharedRoom({ auth: guest, meta, players: { guest: {} } })).toBe(false)
  expect(canManageSharedRoom({ auth: member, meta: { permanent: false }, players: { member: {} } })).toBe(false)
})

test('seat reservation rejects a third active player and frees stale seats', () => {
  const now = 200_000
  const players = {
    one: { uid: 'one', lastSeenAt: now - 1000 },
    two: { uid: 'two', lastSeenAt: now - 2000 },
  }
  expect(reserveSharedSeat(players, { uid: 'three', lastSeenAt: now }, now, 2, 60_000)).toBe(null)

  const recovered = reserveSharedSeat({
    one: { uid: 'one', lastSeenAt: now - 100_000 },
    two: { uid: 'two', lastSeenAt: now - 1000 },
  }, { uid: 'three', lastSeenAt: now }, now, 2, 60_000)
  expect(recovered.removedUids).toEqual(['one'])
  expect(Object.keys(recovered.players).sort()).toEqual(['three', 'two'])
})

test('seat reservation refreshes existing member without consuming another seat', () => {
  const now = 200_000
  const result = reserveSharedSeat({
    one: { uid: 'one' },
    two: { uid: 'two', lastSeenAt: now - 1000 },
  }, { uid: 'one', lastSeenAt: now }, now, 2, 60_000)
  expect(result).toBeTruthy()
  expect(result.players.one.lastSeenAt).toBe(now)
  expect(Object.keys(result.players).length).toBe(2)
})

test('starting a shared board creates one session and preserves active or finished boards', () => {
  const waiting = startSharedGame({ status: 'waiting', elapsedSeconds: 12 }, 50_000, '50-session')
  expect(waiting).toEqual({
    status: 'playing',
    elapsedSeconds: 12,
    startedAt: 50_000,
    resumedAt: 50_000,
    tickAt: 50_000,
    pausedAt: null,
    completedAt: null,
    sessionId: '50-session',
  })
  const paused = { status: 'paused', sessionId: 'old-session' }
  expect(startSharedGame(paused, 60_000, 'new-session')).toBe(paused)
  const completed = { status: 'completed', sessionId: 'done-session' }
  expect(startSharedGame(completed, 60_000, 'new-session')).toBe(completed)
})

test('history IDs remain stable and safe for Realtime Database keys', () => {
  const first = sharedHistoryId('our-table-AB2CD3-p-31', 'session/one')
  expect(first).toBe(sharedHistoryId('our-table-AB2CD3-p-31', 'session/one'))
  for (const character of ['.', '#', '$', '[', ']', '/']) expect(first.includes(character)).toBe(false)
})

test('copy helper reports copied state or requests visible code selection', async () => {
  let copiedText = ''
  expect(await copyTextWithFallback('AB2CD3', {
    clipboard: { writeText: async (value) => { copiedText = value } },
  })).toBe('copied')
  expect(copiedText).toBe('AB2CD3')

  let selected = false
  const documentObject = {
    body: { appendChild: () => {} },
    createElement: () => ({
      style: {},
      setAttribute: () => {},
      focus: () => {},
      select: () => { selected = true },
      remove: () => {},
    }),
    execCommand: () => false,
  }
  expect(await copyTextWithFallback('AB2CD3', {
    clipboard: { writeText: async () => { throw new Error('denied') } },
    documentObject,
  })).toBe('select')
  expect(selected).toBe(true)
})
