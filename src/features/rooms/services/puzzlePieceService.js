import { get, ref, runTransaction, update } from 'firebase/database'

import { database } from '../../../shared/services/firebase'

import { persistence } from '../../../shared/services/persistenceAdapter'

import { canManageRoom } from './roomServiceShared'

import { getLocalRoom, persistLocalRooms, publishLocal } from './localRoomStore'

export async function initializePuzzle(roomId, pieces, user) {
  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    if (!canManageRoom(room, user)) throw new Error('Join this table before preparing its puzzle.')
    const meta = room.meta || {}
    const existingPieces = room.pieces || {}
    const existingTargetMap = room.pieceTargets || {}
    const existingCount = Object.keys(existingPieces).length
    const existingTargetCount = Object.keys(existingTargetMap).length

    if (existingCount === pieces.length && existingTargetCount === pieces.length) return
    if (existingCount && meta.permanent === true) return
    if (existingCount || existingTargetCount) {
      if (meta?.permanent !== true && meta?.hostId !== user.uid) throw new Error('Only the room host can prepare the puzzle.')
    }
    room.pieces = Object.fromEntries(pieces.map((piece) => [piece.id, {
      ...piece,
      groupOffsetX: 0,
      groupOffsetY: 0,
      groupRevision: 0,
      groupCommitRevision: 0,
      groupSize: 1,
      movingBy: null,
      placedBy: null,
    }]))
    room.pieceTargets = Object.fromEntries(pieces.map((piece) => [piece.id, { x: piece.targetX, y: piece.targetY }]))
    room.game.pieceCount = pieces.length
    persistLocalRooms()
    publishLocal(roomId, { type: 'game', game: room.game })
    publishLocal(roomId, { type: 'puzzle-ready' })
    return
  }

  // already seeded? keep the saved progress
  const [metaSnapshot, existing, existingTargets] = await Promise.all([
    get(ref(database, `rooms/${roomId}/meta`)),
    get(ref(database, `rooms/${roomId}/pieces`)),
    get(ref(database, `rooms/${roomId}/pieceTargets`)),
  ])
  const meta = metaSnapshot.val()
  const existingPieces = existing.val() || {}
  const existingTargetMap = existingTargets.val() || {}
  const existingCount = Object.keys(existingPieces).length
  if (existingCount === pieces.length && Object.keys(existingTargetMap).length === pieces.length) return
  if (existingCount && meta?.permanent === true) return // never wipe a saved shared board
  if (existingCount || Object.keys(existingTargetMap).length) {
    if (meta?.permanent !== true && meta?.hostId !== user.uid) throw new Error('Only the room host can prepare the puzzle.')
    const removePatch = {}
    Object.keys(existingPieces).forEach((id) => { removePatch[`rooms/${roomId}/pieces/${id}`] = null })
    Object.keys(existingTargetMap).forEach((id) => { removePatch[`rooms/${roomId}/pieceTargets/${id}`] = null })
    await update(ref(database), removePatch)
  }

  const patch = {}
  for (const piece of pieces) {
    patch[`rooms/${roomId}/pieces/${piece.id}`] = {
      x: piece.x,
      y: piece.y,
      placed: false,
      rotation: piece.rotation || 0,
      movingBy: null,
      lockUntil: 0,
      placedBy: null,
      groupOffsetX: 0,
      groupOffsetY: 0,
      groupRevision: 0,
      groupCommitRevision: 0,
      groupSize: 1,
      updatedAt: Date.now(),
    }
    patch[`rooms/${roomId}/pieceTargets/${piece.id}`] = {
      x: piece.targetX,
      y: piece.targetY,
    }
  }
  patch[`rooms/${roomId}/game/pieceCount`] = pieces.length
  await update(ref(database), patch)
}

export async function resetRoomPuzzle(roomId, levelId, user) {
  if (persistence.isRemote) {
    const metaSnapshot = await get(ref(database, `rooms/${roomId}/meta`))
    const meta = metaSnapshot.val()
    if (meta?.permanent !== true && meta?.hostId !== user.uid) throw new Error('Only the room host can reset the puzzle.')

    const [piecesSnapshot, targetsSnapshot] = await Promise.all([
      get(ref(database, `rooms/${roomId}/pieces`)),
      get(ref(database, `rooms/${roomId}/pieceTargets`)),
    ])
    const resetPatch = {}
    Object.keys(piecesSnapshot.val() || {}).forEach((id) => { resetPatch[`rooms/${roomId}/pieces/${id}`] = null })
    Object.keys(targetsSnapshot.val() || {}).forEach((id) => { resetPatch[`rooms/${roomId}/pieceTargets/${id}`] = null })
    const updatedAt = Date.now()
    Object.assign(resetPatch, {
      [`rooms/${roomId}/meta/levelId`]: levelId,
      [`rooms/${roomId}/meta/status`]: 'waiting',
      [`rooms/${roomId}/meta/updatedAt`]: updatedAt,
      [`rooms/${roomId}/game/levelId`]: levelId,
      [`rooms/${roomId}/game/status`]: 'waiting',
      [`rooms/${roomId}/game/progress`]: 0,
      [`rooms/${roomId}/game/pieceCount`]: 0,
      [`rooms/${roomId}/game/elapsedSeconds`]: 0,
      [`rooms/${roomId}/game/startedAt`]: null,
      [`rooms/${roomId}/game/resumedAt`]: null,
      [`rooms/${roomId}/game/pausedAt`]: null,
      [`rooms/${roomId}/game/completedAt`]: null,
      [`rooms/${roomId}/game/sessionId`]: null,
      [`rooms/${roomId}/game/updatedAt`]: updatedAt,
    })
    await update(ref(database), resetPatch)
    if (meta?.permanent === true && meta.tableCode) {
      await update(ref(database, `tableState/${meta.tableCode}`), { activeLevelId: levelId, updatedAt })
    }
    return
  }

  const room = getLocalRoom(roomId)
  if (!canManageRoom(room, user)) throw new Error('Join this table before restarting its puzzle.')
  room.pieces = {}
  room.pieceTargets = {}
  const updatedAt = Date.now()
  Object.assign(room.meta, { levelId, status: 'waiting', updatedAt })
  Object.assign(room.game, {
    levelId, status: 'waiting', progress: 0, pieceCount: 0, elapsedSeconds: 0,
    startedAt: null, resumedAt: null, pausedAt: null, completedAt: null, sessionId: null, updatedAt,
  })
  persistLocalRooms()
  publishLocal(roomId, { type: 'meta', meta: room.meta })
  publishLocal(roomId, { type: 'game', game: room.game })
  publishLocal(roomId, { type: 'puzzle-ready' })
}

export async function lockPiece(roomId, piece, user) {
  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    const current = room?.pieces[piece.id]
    if (!current || current.placed || (current.movingBy && current.lockUntil > Date.now() && current.movingBy !== user.uid)) return false
    current.movingBy = user.uid
    current.lockUntil = Date.now() + 12000
    publishLocal(roomId, { type: 'piece', piece: { id: piece.id, ...current } })
    return true
  }

  const result = await runTransaction(ref(database, `rooms/${roomId}/pieces/${piece.id}`), (current) => {
    if (!current || current.placed) return
    if (current.movingBy && current.lockUntil > Date.now() && current.movingBy !== user.uid) return
    return { ...current, movingBy: user.uid, lockUntil: Date.now() + 12000 }
  })
  return result.committed
}

export async function movePiece(roomId, pieceId, x, y, user) {

  const now = Date.now()
  const patch = { x, y, groupOffsetX: 0, groupOffsetY: 0, groupRevision: now, lockUntil: now + 12000, updatedAt: now }
  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    const current = room?.pieces[pieceId]
    if (!current || current.movingBy !== user.uid) return
    Object.assign(current, patch)
    publishLocal(roomId, { type: 'piece', piece: { id: pieceId, ...current } })
    return
  }
  await update(ref(database, `rooms/${roomId}/pieces/${pieceId}`), patch)
}

export async function releasePiece(roomId, pieceId, { x, y, placed, rotation = 0 }, user) {
  const now = Date.now()
  const patch = {
    x,
    y,
    placed,
    rotation: Number(rotation) || 0,
    placedBy: placed ? user.uid : null,
    placedByName: placed ? (user.displayName || 'Puzzle Pal') : null,
    movingBy: null,
    lockUntil: 0,
    groupOffsetX: 0,
    groupOffsetY: 0,
    groupRevision: now,
    updatedAt: now,
  }

  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    const current = room?.pieces[pieceId]
    if (!current || current.movingBy !== user.uid) return
    Object.assign(current, patch)
    if (placed) room.game.progress = Object.values(room.pieces).filter((piece) => piece.placed).length
    persistLocalRooms()
    publishLocal(roomId, { type: 'piece', piece: { id: pieceId, ...current } })
    publishLocal(roomId, { type: 'game', game: room.game })
    return
  }

  await update(ref(database, `rooms/${roomId}/pieces/${pieceId}`), patch)
}

export async function movePieces(roomId, items, user, { keepAlive = false } = {}) {
  const now = Date.now()
  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    if (!room) return
    items.forEach(({ id, x, y, rotation }) => {
      const current = room.pieces[id]
      if (!current) return
      const patch = { updatedAt: now }
      if (Number.isFinite(x)) patch.x = x
      if (Number.isFinite(y)) patch.y = y
      if (rotation !== undefined) patch.rotation = Number(rotation) || 0
      if (keepAlive) Object.assign(patch, { movingBy: user.uid, lockUntil: now + 12000 })
      Object.assign(current, patch)
      publishLocal(roomId, { type: 'piece', piece: { id, ...current } })
    })
    return
  }
  const patch = {}
  items.forEach(({ id, x, y, rotation }) => {
    const base = `rooms/${roomId}/pieces/${id}`
    if (Number.isFinite(x)) patch[`${base}/x`] = Math.round(x)
    if (Number.isFinite(y)) patch[`${base}/y`] = Math.round(y)
    if (rotation !== undefined) patch[`${base}/rotation`] = Number(rotation) || 0
    patch[`${base}/updatedAt`] = now
    if (keepAlive) {
      patch[`${base}/movingBy`] = user.uid
      patch[`${base}/lockUntil`] = now + 12000
    }
  })
  await update(ref(database), patch)
}

export async function moveGroup(roomId, groupId, offsetX, offsetY, groupRevision, user) {
  const now = Date.now()
  const patch = {
    groupOffsetX: Math.round(offsetX),
    groupOffsetY: Math.round(offsetY),
    groupRevision: Math.max(now, Number(groupRevision) || 0),
    movingBy: user.uid,
    lockUntil: now + 12000,
    updatedAt: now,
  }

  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    const current = room?.pieces?.[groupId]
    if (!current || current.placed || current.movingBy !== user.uid) return false
    Object.assign(current, patch)
    publishLocal(roomId, { type: 'piece', piece: { id: groupId, ...current } })
    return true
  }

  await update(ref(database, `rooms/${roomId}/pieces/${groupId}`), patch)
  return true
}

export async function releasePieces(roomId, items, user) {
  const now = Date.now()
  const groupRevision = Math.max(now, ...items.map((item) => Number(item.groupRevision) || 0))
  const groupSizes = new Map()
  items.forEach((item) => {
    const group = item.group || item.id
    groupSizes.set(group, (groupSizes.get(group) || 0) + 1)
  })
  const build = ({ id, x, y, placed, rotation = 0, group }) => ({
    x,
    y,
    placed: Boolean(placed),
    rotation: Number(rotation) || 0,
    placedBy: placed ? user.uid : null,
    placedByName: placed ? (user.displayName || 'Puzzle Pal') : null,
    movingBy: null,
    lockUntil: 0,
    updatedAt: now,
    groupRevision,
    groupCommitRevision: groupRevision,
    groupSize: groupSizes.get(group || id) || 1,
    ...(group ? { group } : {}),
    ...(group && id === group || !group ? { groupOffsetX: 0, groupOffsetY: 0 } : {}),
  })

  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    if (!room) return
    items.forEach((item) => {
      const current = room.pieces[item.id]
      if (!current) return
      Object.assign(current, build(item))
      publishLocal(roomId, { type: 'piece', piece: { id: item.id, ...current } })
    })
    room.game.progress = Object.values(room.pieces).filter((piece) => piece.placed).length
    persistLocalRooms()
    publishLocal(roomId, { type: 'game', game: room.game })
    return
  }

  const patch = {}
  items.forEach((item) => {
    Object.entries(build(item)).forEach(([key, value]) => {
      patch[`rooms/${roomId}/pieces/${item.id}/${key}`] = value
    })
  })
  await update(ref(database), patch)
}
