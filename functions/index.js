import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getDatabase } from 'firebase-admin/database'
import { getFirestore } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { sharedHistoryId, TABLE_CODE_PATTERN } from './sharedTableLogic.js'

if (!getApps().length) initializeApp()

const database = getDatabase()
const firestore = getFirestore()
const auth = getAuth()
const ACHIEVEMENT_IDS = [
  'first-table',
  'steady-hands',
  'full-table',
  'master-table',
  'regular',
  'scene-collector',
  'piece-collector',
  'solo-solver',
  'team-player',
  'quick-fit',
]
const MAX_PIECES = 5000
const MAX_COMPLETION_SECONDS = 86400

function requireUser(request) {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in before saving a completion.')
  return uid
}

function makeAchievements({ previousCompletions, players, placedCount, totalTime, personalPieces, uid, levelId }) {
  const previousPieces = previousCompletions.reduce((sum, completion) => {
    const contribution = completion.piecesPlaced
      || completion.contributions?.find((player) => player.uid === uid)?.piecesPlaced
      || 0
    return sum + Number(contribution)
  }, 0)
  const completedLevels = new Set(previousCompletions.map((completion) => completion.levelId))
  completedLevels.add(levelId)
  const candidates = []

  if (!previousCompletions.length) candidates.push('first-table')
  if (personalPieces >= 100) candidates.push('steady-hands')
  if (players.length >= 8) candidates.push('full-table')
  if (placedCount >= 5000) candidates.push('master-table')
  if (previousCompletions.length + 1 >= 5) candidates.push('regular')
  if (completedLevels.size >= 5) candidates.push('scene-collector')
  if (previousPieces + personalPieces >= 500) candidates.push('piece-collector')
  if (players.length === 1) candidates.push('solo-solver')
  if (players.length >= 2) candidates.push('team-player')
  if (placedCount > 0 && totalTime > 0 && totalTime <= placedCount * 20) candidates.push('quick-fit')

  const alreadyEarned = new Set(previousCompletions.flatMap((completion) => completion.achievements || []))
  return candidates.filter((id) => ACHIEVEMENT_IDS.includes(id) && !alreadyEarned.has(id))
}

function completionDetails(room, pieces) {
  const playerMap = new Map()
  for (const [uid, player] of Object.entries(room.players || {})) {
    playerMap.set(uid, { uid, displayName: player.displayName || 'Puzzle Pal', piecesPlaced: 0 })
  }

  for (const piece of Object.values(pieces)) {
    const uid = piece.placedBy
    if (!uid) continue
    const player = playerMap.get(uid) || {
      uid,
      displayName: piece.placedByName || 'Puzzle Pal',
      piecesPlaced: 0,
    }
    player.piecesPlaced += 1
    playerMap.set(uid, player)
  }

  const players = [...playerMap.values()]
  const contributionCounts = Object.fromEntries(players.map((player) => [player.uid, player.piecesPlaced]))
  return { players, contributionCounts }
}

async function writeTableHistory(room, details) {
  const code = room.meta?.tableCode
  if (room.meta?.permanent !== true || !TABLE_CODE_PATTERN.test(String(code || ''))) return

  const { roomId, sessionId, levelId, level, players, totalTime, placedCount, completedAt } = details
  const id = sharedHistoryId(roomId, sessionId)
  const history = {
    id: `${roomId}_${sessionId}`,
    roomId,
    sessionId,
    levelId,
    levelTitle: level?.title || levelId,
    levelOrder: Number(level?.order) || 0,
    difficulty: level?.difficulty || '',
    pieceCount: placedCount,
    description: level?.description || '',
    imageRotation: Number(level?.imageRotation) || 0,
    imageAlt: level?.imageAlt || '',
    totalTime,
    completedAt,
    tableCode: code,
    players: players.map(({ uid, displayName, piecesPlaced }) => ({ uid, displayName, piecesPlaced })),
  }

  await database.ref(`tableHistory/${code}/${id}`).transaction((current) => current || history)
}

export const saveCompletion = onCall({ region: 'us-central1', timeoutSeconds: 60 }, async (request) => {
  const uid = requireUser(request)
  const roomId = request.data?.roomId
  const requestedSessionId = request.data?.sessionId
  if (typeof roomId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(roomId)
    || typeof requestedSessionId !== 'string' || !requestedSessionId || requestedSessionId.length > 128) {
    throw new HttpsError('invalid-argument', 'A room ID and session ID are required.')
  }

  const roomSnapshot = await database.ref(`rooms/${roomId}`).get()
  const room = roomSnapshot.val()
  if (!room) throw new HttpsError('not-found', 'Puzzle room no longer exists.')
  if (!room.players?.[uid]) throw new HttpsError('permission-denied', 'Join this room before saving its completion.')

  const game = room.game || {}
  const sessionId = String(game.sessionId || '')
  if (!sessionId || requestedSessionId !== sessionId) {
    throw new HttpsError('failed-precondition', 'This puzzle session has changed.')
  }
  if (game.status !== 'completed' && room.meta?.status !== 'completed') {
    throw new HttpsError('failed-precondition', 'Finish every piece before saving this completion.')
  }

  const pieces = room.pieces || {}
  const pieceEntries = Object.entries(pieces)
  const placedCount = pieceEntries.filter(([, piece]) => piece?.placed === true).length
  if (!pieceEntries.length || pieceEntries.length > MAX_PIECES || placedCount !== pieceEntries.length) {
    throw new HttpsError('failed-precondition', 'Finish every piece before saving this completion.')
  }

  const levelId = String(game.levelId || room.meta?.levelId || '')
  if (!levelId) throw new HttpsError('failed-precondition', 'Puzzle level is missing.')
  const elapsed = Number(game.elapsedSeconds)
  const totalTime = Number.isFinite(elapsed)
    ? Math.max(0, Math.min(MAX_COMPLETION_SECONDS, Math.floor(elapsed)))
    : 0
  const completedAt = Date.now()
  const { players, contributionCounts } = completionDetails(room, pieces)
  const callerPieces = contributionCounts[uid] || 0
  const docId = sharedHistoryId(roomId, sessionId)
  const completionRef = firestore.doc(`users/${uid}/completions/${docId}`)
  const profileRef = firestore.doc(`users/${uid}`)
  const existing = await completionRef.get()

  await writeTableHistory(room, {
    roomId,
    sessionId,
    levelId,
    level: (await firestore.doc(`levels/${levelId}`).get()).data(),
    players,
    totalTime,
    placedCount,
    completedAt,
  })

  if (existing.exists) return { saved: true, achievements: existing.data().achievements || [] }

  const previousSnapshot = await firestore.collection('users').doc(uid).collection('completions').get()
  const previousCompletions = previousSnapshot.docs.map((entry) => entry.data())
  const achievements = makeAchievements({
    previousCompletions,
    players,
    placedCount,
    totalTime,
    personalPieces: callerPieces,
    uid,
    levelId,
  })
  const xpEarned = 50 + callerPieces * 2
  const completion = {
    roomId,
    levelId,
    participants: players.map((player) => player.uid),
    contributions: players.map(({ uid: playerUid, displayName, piecesPlaced }) => ({
      uid: playerUid,
      displayName,
      piecesPlaced,
    })),
    totalTime,
    placedCount,
    completedAt,
    sessionId,
    piecesPlaced: callerPieces,
    achievements,
    xpEarned,
  }

  let result = { saved: true, achievements }
  await firestore.runTransaction(async (transaction) => {
    const [completionSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(completionRef),
      transaction.get(profileRef),
    ])
    if (completionSnapshot.exists) {
      result = { saved: true, achievements: completionSnapshot.data().achievements || [] }
      return
    }

    const currentXp = Number(profileSnapshot.data()?.xp) || 0
    transaction.set(completionRef, completion)
    transaction.set(profileRef, {
      uid,
      xp: currentXp + xpEarned,
      updatedAt: completedAt,
    }, { merge: true })
  })
  return result
})

async function deleteFirestoreData(uid) {
  const userRef = firestore.doc(`users/${uid}`)
  const globalCompletions = await firestore.collection('completions')
    .where('participants', 'array-contains', uid)
    .get()
  const relatedCompletions = await firestore.collectionGroup('completions')
    .where('participants', 'array-contains', uid)
    .get()

  for (let offset = 0; offset < globalCompletions.docs.length; offset += 400) {
    const batch = firestore.batch()
    globalCompletions.docs.slice(offset, offset + 400).forEach((document) => batch.delete(document.ref))
    await batch.commit()
  }
  const relatedDocs = relatedCompletions.docs.filter((document) =>
    !document.ref.path.startsWith(`users/${uid}/completions/`) && !document.ref.path.startsWith('completions/'))
  for (let offset = 0; offset < relatedDocs.length; offset += 400) {
    const batch = firestore.batch()
    relatedDocs.slice(offset, offset + 400).forEach((document) => {
      const record = document.data()
      const update = {
        participants: (record.participants || []).filter((participantUid) => participantUid !== uid),
      }
      if (Array.isArray(record.contributions)) {
        update.contributions = record.contributions.filter((contribution) => contribution.uid !== uid)
      }
      batch.update(document.ref, update)
    })
    await batch.commit()
  }
  await firestore.recursiveDelete(userRef)
}

function tableCodesForUser(tableCodes, uid) {
  return new Set(Object.entries(tableCodes || {})
    .filter(([, ownerUid]) => ownerUid === uid)
    .map(([code]) => code))
}

async function deleteRealtimeDatabaseData(uid) {
  const [tableCodesSnapshot, userTablesSnapshot, roomsSnapshot, tableHistorySnapshot] = await Promise.all([
    database.ref('tableCodes').get(),
    database.ref('userTables').get(),
    database.ref('rooms').get(),
    database.ref('tableHistory').get(),
  ])
  const ownedCodes = tableCodesForUser(tableCodesSnapshot.val(), uid)
  const allUserTables = userTablesSnapshot.val() || {}
  const tableCodeOwners = tableCodesSnapshot.val() || {}
  const ownTables = allUserTables[uid] || {}
  const savedOwnedCodes = [ownTables.ownCode, ...Object.keys(ownTables.ownedCodes || {})]
  savedOwnedCodes.forEach((code) => {
    if (TABLE_CODE_PATTERN.test(String(code || '')) && (!tableCodeOwners[code] || tableCodeOwners[code] === uid)) ownedCodes.add(code)
  })
  const rooms = roomsSnapshot.val() || {}
  const histories = tableHistorySnapshot.val() || {}
  Object.values(rooms).forEach((room) => {
    const meta = room?.meta || {}
    const code = meta.tableCode
    if (meta.permanent === true && meta.ownerId === uid && TABLE_CODE_PATTERN.test(String(code || ''))
      && (!tableCodeOwners[code] || tableCodeOwners[code] === uid)) ownedCodes.add(code)
  })
  const updates = {
    [`userTables/${uid}`]: null,
    [`roomJoinAttempts/${uid}`]: null,
  }

  for (const code of ownedCodes) {
    updates[`tableCodes/${code}`] = null
    updates[`tableState/${code}`] = null
    updates[`tableHistory/${code}`] = null
  }

  for (const [tableUid, tableData] of Object.entries(allUserTables)) {
    if (tableUid === uid) continue
    if (tableData?.ownCode && ownedCodes.has(tableData.ownCode)) updates[`userTables/${tableUid}/ownCode`] = null
    for (const code of ownedCodes) {
      if (tableData?.ownedCodes?.[code]) updates[`userTables/${tableUid}/ownedCodes/${code}`] = null
      if (tableData?.joinedCodes?.[code]) updates[`userTables/${tableUid}/joinedCodes/${code}`] = null
    }
  }

  for (const [roomId, room] of Object.entries(rooms)) {
    const meta = room?.meta || {}
    const ownRoom = (meta.permanent === true && (meta.ownerId === uid || ownedCodes.has(meta.tableCode)))
      || (meta.permanent !== true && meta.hostId === uid)
    if (ownRoom) {
      updates[`rooms/${roomId}`] = null
      if (meta.permanent !== true && meta.roomCode) updates[`roomCodes/${meta.roomCode}`] = null
      continue
    }

    if (room?.players?.[uid]) updates[`rooms/${roomId}/players/${uid}`] = null
    for (const [pieceId, piece] of Object.entries(room?.pieces || {})) {
      if (piece?.placedBy === uid) {
        updates[`rooms/${roomId}/pieces/${pieceId}/placedBy`] = null
        updates[`rooms/${roomId}/pieces/${pieceId}/placedByName`] = null
      }
      if (piece?.movingBy === uid) {
        updates[`rooms/${roomId}/pieces/${pieceId}/movingBy`] = null
        updates[`rooms/${roomId}/pieces/${pieceId}/lockUntil`] = 0
      }
    }
    if (room?.chatThrottle?.[uid]) updates[`rooms/${roomId}/chatThrottle/${uid}`] = null
    for (const [messageId, message] of Object.entries(room?.chat || {})) {
      if (message?.uid === uid) updates[`rooms/${roomId}/chat/${messageId}`] = null
    }
  }

  for (const [code, records] of Object.entries(histories)) {
    if (ownedCodes.has(code)) continue
    for (const [historyId, record] of Object.entries(records || {})) {
      if (!Array.isArray(record?.players) || !record.players.some((player) => player.uid === uid)) continue
      const remainingPlayers = record.players.filter((player) => player.uid !== uid)
      if (!remainingPlayers.length) updates[`tableHistory/${code}/${historyId}`] = null
      else updates[`tableHistory/${code}/${historyId}/players`] = remainingPlayers
    }
  }

  const paths = Object.entries(updates)
  for (let offset = 0; offset < paths.length; offset += 400) {
    await database.ref().update(Object.fromEntries(paths.slice(offset, offset + 400)))
  }
}

export const deleteAccount = onCall({ region: 'us-central1', timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const uid = requireUser(request)
  const authTime = Number(request.auth.token.auth_time)
  if (!Number.isFinite(authTime) || Date.now() / 1000 - authTime > 10 * 60) {
    throw new HttpsError('failed-precondition', 'Sign in again before deleting your account.')
  }

  await deleteFirestoreData(uid)
  await deleteRealtimeDatabaseData(uid)
  try {
    await auth.deleteUser(uid)
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') throw error
  }
  return { deleted: true }
})
