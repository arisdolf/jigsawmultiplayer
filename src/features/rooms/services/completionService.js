import { ref, runTransaction, get } from 'firebase/database'

import { database } from '../../../shared/services/firebase'

import { loadFirestore } from '../../../shared/services/firebaseFirestore.js'

import { persistence } from '../../../shared/services/persistenceAdapter'

import { personalProgress } from '../../../shared/utils/progress'

import { normalizeTableCode, sharedTableCodeFromRoomId } from '../utils/sharedTable'

import { SHARED_HISTORY_KEY, sharedBase, sharedTableOf } from './roomServiceShared'

export async function recordSharedCompletion({ roomId, sessionId, level, players, totalTime, placedCount, contributionCounts = {}, uid }) {
  const base = sharedTableOf(roomId)
  const localKey = `${SHARED_HISTORY_KEY}-${base}`
  const id = `${roomId}_${sessionId || 'session'}`
  const record = {
    id,
    roomId,
    sessionId: sessionId || null,
    levelId: level.id,
    levelTitle: level.title,
    levelOrder: Number(level.order) || 0,
    difficulty: level.difficulty || '',
    pieceCount: Number(level.pieceCount) || Number(placedCount) || 0,
    description: level.description || '',
    imageRotation: level.imageRotation || 0,
    imageAlt: level.imageAlt || '',
    totalTime: Math.max(0, Number(totalTime) || 0),
    completedAt: Date.now(),
    players: (players || []).map((player) => ({
      uid: player.uid,
      displayName: player.displayName || 'Puzzle Pal',
      piecesPlaced: Number(contributionCounts[player.uid]) || 0,
    })),
  }
  if (persistence.isRemote) {
    const code = sharedTableCodeFromRoomId(roomId)
    if (!code) throw new Error('Shared table code is missing.')
    const historyRef = ref(database, `tableHistory/${code}/${id}`)
    const result = await runTransaction(historyRef, (current) => current == null ? record : undefined)
    if (!result.committed && !result.snapshot.exists()) throw new Error('Could not save table history.')
    return recordCompletion({ roomId, sessionId, levelId: level.id, players, totalTime, placedCount, contributionCounts, uid })
  }

  const saved = JSON.parse(persistence.getItem(localKey) || '[]')
  if (!saved.some((r) => r.id === id)) {
    saved.push(record)
    persistence.setItem(localKey, JSON.stringify(saved.slice(-200)))
  }
  return recordCompletion({ roomId, sessionId, levelId: level.id, players, totalTime, placedCount, contributionCounts, uid })
}

export async function getSharedHistory(code) {
  const normalizedCode = normalizeTableCode(code)
  if (!normalizedCode) return []
  const base = sharedBase(normalizedCode)
  let list = []
  if (persistence.isRemote) {
    const snap = await get(ref(database, `tableHistory/${normalizedCode}`))
    list = snap.exists() ? Object.entries(snap.val()).map(([id, record]) => ({ id, ...record })) : []
  } else {
    try { list = JSON.parse(persistence.getItem(`${SHARED_HISTORY_KEY}-${base}`) || '[]') } catch { /* ignore */ }
  }
  return list.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
}

export async function getSharedHistoryForTables(codes = []) {
  const unique = [...new Set(codes.map(normalizeTableCode).filter(Boolean))]
  const results = await Promise.allSettled(unique.map((code) => getSharedHistory(code)))
  const merged = []
  results.forEach((result, index) => {
    if (result.status !== 'fulfilled') return // one failing table shouldn't hide the rest
    result.value.forEach((record) => merged.push({ ...record, tableCode: unique[index] }))
  })
  return merged.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
}

export async function recordCompletion({ roomId, sessionId, levelId, players, totalTime, placedCount, contributionCounts = {}, uid }) {
  if (persistence.isRemote) {
    const firestoreSdk = await loadFirestore()
    if (firestoreSdk) {
      const { doc, setDoc, firestore } = firestoreSdk
      const completionId = `${roomId}_${sessionId}`
      const previous = await getUserCompletions(uid)
      const existing = previous.find((record) => record.id === completionId)
      if (existing) return { saved: true, achievements: existing.achievements || [] }
      const progress = personalProgress([...previous, {
        id: completionId, uid, levelId, piecesPlaced: contributionCounts[uid] || 0,
        pieceCount: placedCount, placedCount, totalTime, completedAt: Date.now(),
        playerCount: players.length,
      }], uid)
      const achievements = progress.find((record) => record.id === completionId)?.achievements || []
      await setDoc(doc(firestore, 'users', uid, 'completions', completionId), {
        uid, levelId, pieceCount: Math.max(1, Number(placedCount) || 1),
        piecesPlaced: Number(contributionCounts[uid]) || 0,
        totalTime: Math.max(Number(placedCount) || 1, Math.ceil(Number(totalTime) || 0)), completedAt: Date.now(),
        playerCount: players.length, achievements,
      })
      return { saved: true, achievements }
    }
  }
  const completion = {
    roomId,
    levelId,
    participants: players.map((player) => player.uid),
    contributions: players.map(({ uid, displayName }) => ({ uid, displayName, piecesPlaced: contributionCounts[uid] || 0 })),
    totalTime,
    placedCount,
    completedAt: Date.now(),
  }

  const saved = JSON.parse(persistence.getItem('jigsawmult-demo-completions') || '[]')
  const previousForUser = saved.filter((record) => record.participants.includes(uid))
  const achievements = personalProgress([...previousForUser, { id: `${roomId}_${sessionId}`, levelId, piecesPlaced: contributionCounts[uid] || 0, placedCount, totalTime, playerCount: players.length, completedAt: Date.now() }], uid).at(-1)?.achievements || []
  completion.achievements = achievements
  saved.push({ id: crypto.randomUUID(), ...completion })
  persistence.setItem('jigsawmult-demo-completions', JSON.stringify(saved.slice(-200)))
  return { saved: true, achievements }
}

export async function getUserCompletions(uid) {
  if (!uid) return []
  let cloud = []
  try {
    const firestoreSdk = await loadFirestore()
    if (firestoreSdk) {
      const { collection, getDocs, firestore } = firestoreSdk
      const snapshot = await getDocs(collection(firestore, 'users', uid, 'completions'))
      cloud = snapshot.docs.map((completion) => ({ id: completion.id, ...completion.data() }))
    }
  } catch {
    // fall back to the records saved on this device
  }
  let local = []
  try {
    const saved = JSON.parse(persistence.getItem('jigsawmult-demo-completions') || '[]')
    local = saved.filter((completion) => completion.participants?.includes(uid))
  } catch {
    // ignore unreadable local data
  }
  const recordsById = new Map()
  for (const record of local) recordsById.set(record.id, record)
  for (const record of cloud) recordsById.set(record.id, record)
  return personalProgress([...recordsById.values()], uid)
}
