import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, deleteDoc, setDoc, updateDoc } from 'firebase/firestore'
import { ref, remove, serverTimestamp, set } from 'firebase/database'

const projectId = 'demo-jigsawmult'
const roomId = 'room-one'
const tableCode = 'ABCDEF'
let testEnv

before(async () => {
  const [databaseRules, firestoreRules] = await Promise.all([
    readFile(new URL('../database.rules.json', import.meta.url), 'utf8'),
    readFile(new URL('../firestore.rules', import.meta.url), 'utf8'),
  ])
  testEnv = await initializeTestEnvironment({
    projectId,
    database: { host: '127.0.0.1', port: Number(process.env.FIREBASE_DATABASE_EMULATOR_HOST?.split(':').pop() || 9100), rules: databaseRules },
    firestore: { host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').pop() || 8180), rules: firestoreRules },
  })
})

beforeEach(async () => {
  await testEnv.clearDatabase()
  await testEnv.clearFirestore()
})

after(async () => {
  await testEnv?.cleanup()
})

function databaseFor(uid, provider = 'password') {
  return testEnv.authenticatedContext(uid, {
    firebase: { sign_in_provider: provider },
  }).database()
}

test('invite races reserve eight seats and preserve the first finish', async () => {
  const racers = Array.from({ length: 9 }, (_, index) => databaseFor(`racer-${index}`))
  const path = 'races/ABCDEF'
  await assertSucceeds(set(ref(racers[0], path), { hostId: 'racer-0', levelId: 'level-01', players: { seat1: 'racer-0' } }))
  for (let index = 1; index < 8; index++) await assertSucceeds(set(ref(racers[index], `${path}/players/seat${index + 1}`), `racer-${index}`))
  await assertFails(set(ref(racers[8], `${path}/players/seat9`), 'racer-8'))
  for (let index = 0; index < 8; index++) await assertSucceeds(set(ref(racers[index], `${path}/ready/racer-${index}`), serverTimestamp()))
  await assertFails(set(ref(racers[0], path + '/winner'), { uid: 'racer-0', at: serverTimestamp() }))
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const past = Date.now() - 10000
    await set(ref(context.database(), path + '/ready'), Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`racer-${index}`, past])))
  })
  await assertSucceeds(set(ref(racers[0], path + '/winner'), { uid: 'racer-0', at: serverTimestamp() }))
  await assertFails(set(ref(racers[1], path + '/winner'), { uid: 'racer-1', at: serverTimestamp() }))
  await assertSucceeds(set(ref(racers[1], path + '/finished/racer-1'), serverTimestamp()))
  await assertFails(set(ref(racers[8], path + '/finished/racer-8'), serverTimestamp()))
})

function firestoreFor(uid, claims = {}) {
  return testEnv.authenticatedContext(uid, claims).firestore()
}

async function seedPermanentTable() {
  const now = Date.now()
  const metadata = {
    roomCode: tableCode,
    tableCode,
    ownerId: 'owner',
    hostId: 'owner',
    levelId: 'level-01',
    status: 'playing',
    isPublic: false,
    permanent: true,
    createdAt: now,
    updatedAt: now,
  }
  const player = { uid: 'owner', displayName: 'Owner', joinedAt: now, lastSeenAt: now }
  const piece = { x: 10, y: 20, placed: false, rotation: 0, lockUntil: 0, updatedAt: now }

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.database()
    await set(ref(database, `tableCodes/${tableCode}`), 'owner')
    await set(ref(database, `tableState/${tableCode}`), { activeLevelId: 'level-01' })
    await set(ref(database, `userTables/owner`), {
      ownCode: tableCode,
      ownedCodes: { [tableCode]: true },
      joinedCodes: { [tableCode]: true },
    })
    await set(ref(database, `rooms/${roomId}/meta`), metadata)
    await set(ref(database, `rooms/${roomId}/players/owner`), player)
    await set(ref(database, `rooms/${roomId}/pieces/piece-one`), piece)
  })
  return { now }
}

function validCompletion(uid = 'owner') {
  return {
    uid,
    levelId: 'level-01',
    pieceCount: 12,
    piecesPlaced: 12,
    totalTime: 24,
    completedAt: Date.now(),
    playerCount: 1,
    achievements: [],
  }
}

async function assertDeniedWithLabel(operation, label) {
  try {
    await assertFails(operation)
  } catch (error) {
    error.message = `${label}: ${error.message}`
    throw error
  }
}

test('another user cannot delete a table or reclaim its code', async () => {
  await seedPermanentTable()
  const stranger = databaseFor('stranger')
  const owner = databaseFor('owner')

  await assertFails(remove(ref(stranger, `rooms/${roomId}`)))
  await assertFails(remove(ref(stranger, `tableState/${tableCode}`)))
  await assertFails(remove(ref(stranger, `tableCodes/${tableCode}`)))
  await assertFails(set(ref(stranger, `tableCodes/${tableCode}`), 'stranger'))
  await assertSucceeds(set(ref(owner, 'tableCodes/GHJKLM'), 'owner'))
})

test('non-members cannot write puzzle pieces or chat', async () => {
  const { now } = await seedPermanentTable()
  const outsider = databaseFor('outsider')
  const owner = databaseFor('owner')
  const piece = { x: 15, y: 25, placed: false, rotation: 0, lockUntil: 0, updatedAt: now }
  const ownerMessageAt = Date.now() - 500

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.database()
    await set(ref(database, `rooms/${roomId}/chatThrottle/outsider`), {
      sentAt: now - 1000,
      messageId: 'outsider-message',
    })
  })

  await assertFails(set(ref(outsider, `rooms/${roomId}/pieces/piece-two`), piece))
  await assertFails(set(ref(outsider, `rooms/${roomId}/chat/outsider-message`), {
    uid: 'outsider',
    displayName: 'Outsider',
    text: 'hello',
    createdAt: now - 1000,
  }))
  await assertSucceeds(set(ref(owner, `rooms/${roomId}/pieces/piece-two`), piece))
  await assertSucceeds(set(ref(owner, `rooms/${roomId}/chatThrottle/owner`), {
    sentAt: ownerMessageAt,
    messageId: 'owner-message',
  }))
  await assertSucceeds(set(ref(owner, `rooms/${roomId}/chat/owner-message`), {
    uid: 'owner',
    displayName: 'Owner',
    text: 'valid member message',
    createdAt: ownerMessageAt,
  }))
})

test('chat throttle rejects rapid sends and forged sender IDs', async () => {
  const { now } = await seedPermanentTable()
  const owner = databaseFor('owner')
  const previousSentAt = now - 1500

  await assertSucceeds(set(ref(owner, `rooms/${roomId}/chatThrottle/owner`), {
    sentAt: previousSentAt,
    messageId: 'previous-message',
  }))

  await assertFails(set(ref(owner, `rooms/${roomId}/chatThrottle/owner`), {
    sentAt: previousSentAt + 500,
    messageId: 'rapid-message',
  }))

  const sentAt = Date.now() - 500
  await assertSucceeds(set(ref(owner, `rooms/${roomId}/chatThrottle/owner`), {
    sentAt,
    messageId: 'forged-message',
  }))
  await assertFails(set(ref(owner, `rooms/${roomId}/chat/forged-message`), {
    uid: 'someone-else',
    displayName: 'Owner',
    text: 'forged sender',
    createdAt: sentAt,
  }))
})

test('anonymous users cannot create permanent tables', async () => {
  const guest = databaseFor('guest', 'anonymous')

  await assertFails(set(ref(guest, 'tableCodes/GHJKLM'), 'guest'))
})

test('users cannot write another user’s completion', async () => {
  const stranger = firestoreFor('stranger')

  await assertFails(setDoc(
    doc(stranger, 'users', 'owner', 'completions', 'forged'),
    validCompletion('owner'),
  ))
})

test('completion creation rejects invalid IDs, shapes, and numeric bounds', async () => {
  const owner = firestoreFor('owner')
  const cases = [
    ['invalid ID', 'bad.id', validCompletion()],
    ['long ID', 'a'.repeat(151), validCompletion()],
    ['extra field', 'extra-field', { ...validCompletion(), extra: true }],
    ['wrong UID', 'wrong-uid', validCompletion('stranger')],
    ['missing field', 'missing-field', (() => { const value = validCompletion(); delete value.levelId; return value })()],
    ['zero pieces', 'zero-pieces', { ...validCompletion(), pieceCount: 0, piecesPlaced: 0 }],
    ['too many pieces', 'too-many-pieces', { ...validCompletion(), pieceCount: 5001, piecesPlaced: 5001, totalTime: 5001 }],
    ['fractional count', 'fractional-count', { ...validCompletion(), pieceCount: 1.5, piecesPlaced: 1 }],
    ['negative placed count', 'negative-placed', { ...validCompletion(), piecesPlaced: -1 }],
    ['placed count exceeds total', 'over-placed', { ...validCompletion(), piecesPlaced: 13 }],
    ['time below minimum', 'short-time', { ...validCompletion(), totalTime: 11 }],
    ['zero players', 'zero-players', { ...validCompletion(), playerCount: 0 }],
    ['too many players', 'too-many-players', { ...validCompletion(), playerCount: 9 }],
    ['non-list achievements', 'bad-achievements', { ...validCompletion(), achievements: 'first' }],
  ]

  for (const [label, completionId, payload] of cases) {
    await assertDeniedWithLabel(
      setDoc(doc(owner, 'users', 'owner', 'completions', completionId), payload),
      label,
    )
  }
})

test('completion updates are denied and owner deletes remain available for account removal', async () => {
  const owner = firestoreFor('owner')
  const stranger = firestoreFor('stranger')
  const completionRef = doc(owner, 'users', 'owner', 'completions', 'account-removal')
  await assertSucceeds(setDoc(completionRef, validCompletion()))
  await assertFails(updateDoc(completionRef, { totalTime: 25 }))
  await assertFails(deleteDoc(doc(stranger, 'users', 'owner', 'completions', 'account-removal')))
  await assertSucceeds(deleteDoc(completionRef))
})

test('non-admins cannot create, update, or delete levels', async () => {
  const nonAdmin = firestoreFor('member')
  const levelRef = doc(nonAdmin, 'levels', 'existing-level')
  const level = {
    title: 'Level One',
    pieceCount: 12,
    difficulty: 'easy',
    imageURL: '/assets/level-01.webp',
  }

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'levels', 'existing-level'), level)
  })

  await assertFails(setDoc(doc(nonAdmin, 'levels', 'new-level'), level))
  await assertFails(updateDoc(levelRef, { title: 'Changed' }))
  await assertFails(deleteDoc(levelRef))
  await assertSucceeds(setDoc(doc(firestoreFor('admin', { admin: true }), 'levels', 'admin-level'), level))
})
