import { get, onDisconnect, push, ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database'

import { database } from '../../../shared/services/firebase'

import { persistence } from '../../../shared/services/persistenceAdapter'

import { canPlayMultiplayer, normalizeTableCode, sharedLevelRoomId } from '../utils/sharedTable'

import { canManageRoom, localActiveLevelKey, localRoomId, makePlayer, SHARED_MAX_PLAYERS, SHARED_ROOM_ID, STALE_MS } from './roomServiceShared'

import { findLocalRoomByRoomCode, getLocalRoom, latestStoredRoom, persistLocalRooms, publishLocal, setLocalRoom } from './localRoomStore'

import { newTableCode, rememberLocalTable } from './tableService'

const JOIN_RATE_LIMIT_MS = 3000

const CHAT_RATE_LIMIT_MS = 1500

const localJoinAttempts = new Map()

const localChatAttempts = new Map()

async function throttleJoinAttempt(user, code) {
  const now = Date.now()
  const previous = localJoinAttempts.get(user.uid) || 0
  if (now - previous < JOIN_RATE_LIMIT_MS) throw new Error('Please wait before trying another room code.')
  localJoinAttempts.set(user.uid, now)
  if (!persistence.isRemote) {
    return
  }

  const attempt = await runTransaction(ref(database, `roomJoinAttempts/${user.uid}`), (current) => {
    if (now - (Number(current?.attemptedAt) || 0) < JOIN_RATE_LIMIT_MS) return
    return { attemptedAt: serverTimestamp(), code }
  })
  if (!attempt.committed) throw new Error('Please wait before trying another room code.')
}

async function joinRoomSeat({ roomId, user, player, maxPlayers, canPruneStale }) {
  const playersRef = ref(database, `rooms/${roomId}/players`)
  let players = (await get(playersRef)).val() || {}
  const now = Date.now()
  if (canPruneStale) {
    const staleUids = Object.entries(players)
      .filter(([uid, entry]) => uid !== user.uid && now - Number(entry?.lastSeenAt || entry?.joinedAt || 0) >= STALE_MS)
      .map(([uid]) => uid)
    await Promise.all(staleUids.map((uid) => remove(ref(database, `rooms/${roomId}/players/${uid}`))))
    staleUids.forEach((uid) => { delete players[uid] })
  }
  if (!players[user.uid] && Object.keys(players).length >= maxPlayers) {
    throw new Error(maxPlayers === 2 ? 'Both seats at this table are already taken.' : 'This room is full.')
  }

  const seat = await runTransaction(ref(database, `rooms/${roomId}/players/${user.uid}`), (current) => ({
    ...(current || player),
    lastSeenAt: now,
  }))
  if (!seat.committed) throw new Error('Could not join the room. Try again.')
  return seat.snapshot.val()
}

async function joinSharedTableClient({ user, player, tableCode, levelId, activateLevel, preferLevel }) {
  let ownerId = (await get(ref(database, `tableCodes/${tableCode}`))).val()
  if (!ownerId) { 
    // repair: a table saved to this account whose code reservation is missing
    const mine = await get(ref(database, `userTables/${user.uid}`))
    const isMine = normalizeTableCode(mine.child('ownCode').val()) === tableCode || mine.child(`ownedCodes/${tableCode}`).exists()
    if (!isMine) throw new Error('No table has that code.')
    const claim = await runTransaction(ref(database, `tableCodes/${tableCode}`), (current) => (current == null ? user.uid : undefined))
    ownerId = claim.snapshot.val() || user.uid
  }
  const activeId = (await get(ref(database, `tableState/${tableCode}/activeLevelId`))).val()
  const chosen = (preferLevel || activateLevel || !activeId) ? levelId : activeId
  const id = sharedLevelRoomId(tableCode, chosen, SHARED_ROOM_ID)
  const now = Date.now()
  const base = `rooms/${id}`
  const meta0 = {
    roomCode: tableCode, tableCode, ownerId, hostId: ownerId, levelId: chosen, status: 'playing',
    isPublic: false, permanent: true, createdAt: now, updatedAt: now, title: 'Our table',
  }
  const game0 = {
    shared: true, levelId: chosen, status: 'playing', progress: 0, elapsedSeconds: 0,
    startedAt: now, resumedAt: now, tickAt: now, pausedAt: null, completedAt: null,
    sessionId: `${now}-${Math.random().toString(36).slice(2, 8)}`, pieceCount: 0,
  }
  let meta = (await runTransaction(ref(database, `${base}/meta`), (c) => c || meta0)).snapshot.val()
  let game = (await runTransaction(ref(database, `${base}/game`), (c) => c || game0)).snapshot.val()
  if (game.status === 'waiting') {
    game = (await runTransaction(ref(database, `${base}/game`), (c) => (c?.status === 'waiting'
      ? { ...c, status: 'playing', startedAt: now, resumedAt: now, tickAt: now, pausedAt: null, completedAt: null, sessionId: game0.sessionId }
      : c))).snapshot.val()
  }
  if (game.status === 'playing' && meta.status === 'waiting') {
    meta = (await runTransaction(ref(database, `${base}/meta`), (c) => (c?.status === 'waiting' ? { ...c, status: 'playing', updatedAt: now } : c))).snapshot.val()
  }

  const joinedPlayer = await joinRoomSeat({
    roomId: id,
    user,
    player,
    maxPlayers: SHARED_MAX_PLAYERS,
    canPruneStale: ownerId === user.uid,
  })

  await set(ref(database, `userTables/${user.uid}/joinedCodes/${tableCode}`), true)
  await update(ref(database, `tableState/${tableCode}`), { activeLevelId: chosen, updatedAt: Date.now() })
  return { id, meta, game, player: joinedPlayer }
}

async function joinRoomClient({ code, user, displayName, resumeOwned }) {
  const roomId = (await get(ref(database, `roomCodes/${code}`))).val()
  if (!roomId) throw new Error('No room has that code.')
  const [metaSnap, gameSnap] = await Promise.all([
    get(ref(database, `rooms/${roomId}/meta`)),
    get(ref(database, `rooms/${roomId}/game`)),
  ])
  const meta = metaSnap.val()
  const game = gameSnap.val() || {}
  if (!meta || meta.roomCode !== code) throw new Error('No room has that code.')
  if (meta.permanent === true) throw new Error('Join this table from the Together page.')
  const ownSolo = resumeOwned && meta.hostId === user.uid
  if (!canPlayMultiplayer(user) && !(ownSolo && meta.multiplayerEnabled === false)) {
    throw new Error('This room needs a signed-in account. Guests can reopen only their own solo room.')
  }
  if (canPlayMultiplayer(user) && meta.multiplayerEnabled === false && !ownSolo) {
    throw new Error('This room is a private solo save.')
  }
  if (meta.status === 'completed' || game.status === 'completed') throw new Error('That room is no longer available.')

  const player = makePlayer(user, displayName)
  const joinedPlayer = await joinRoomSeat({
    roomId,
    user,
    player,
    maxPlayers: 8,
    canPruneStale: meta.hostId === user.uid,
  })
  const joined = (await get(ref(database, `rooms/${roomId}/players`))).val() || {}
  const hadOtherPlayers = Object.keys(joined).some((uid) => uid !== user.uid)
  const now = Date.now()
  if (!joined[meta.hostId]) await update(ref(database, `rooms/${roomId}/meta`), { hostId: user.uid, updatedAt: now })
  if (!hadOtherPlayers && game.status === 'playing') {
    await update(ref(database, `rooms/${roomId}/game`), { resumedAt: now, tickAt: now, updatedAt: now })
  }
  return { id: roomId, player: joinedPlayer }
}

export async function heartbeatShared(roomId, user) {
  if (!persistence.isRemote || !user) return
  await update(ref(database, `rooms/${roomId}/players/${user.uid}`), { lastSeenAt: Date.now() })
}

export async function enterSharedRoom({ user, displayName, levelId, code, activateLevel = false, preferLevel = false }) {
  if (!canPlayMultiplayer(user)) throw new Error('Sign in with an account to play together.')
  if (levelId == null || levelId === '') throw new Error('Choose a puzzle for the shared table.')
  const tableCode = normalizeTableCode(code)
  if (!tableCode) throw new Error('Enter a valid 6-character table code.')
  await throttleJoinAttempt(user, tableCode)
  let selectedLevelId = String(levelId)
  if (!persistence.isRemote) {
    const activeLevelId = persistence.getItem(localActiveLevelKey(tableCode))
    if (!preferLevel && !activateLevel && activeLevelId) selectedLevelId = activeLevelId
    if (activateLevel || preferLevel || !activeLevelId) persistence.setItem(localActiveLevelKey(tableCode), selectedLevelId)
  }
  const now = Date.now()
  const player = makePlayer(user, displayName)
  const meta = {
    roomCode: tableCode, tableCode, ownerId: user.uid, hostId: user.uid, levelId: selectedLevelId, status: 'playing',
    isPublic: false, permanent: true, createdAt: now, updatedAt: now, title: 'Our table',
  }
  const game = {
    shared: true, levelId: selectedLevelId, status: 'playing', progress: 0, elapsedSeconds: 0,
    startedAt: now, resumedAt: now, tickAt: now, pausedAt: null, completedAt: null,
    sessionId: `${now}-${Math.random().toString(36).slice(2, 8)}`, pieceCount: 0,
  }

  if (!persistence.isRemote) {
    const id = sharedLevelRoomId(tableCode, selectedLevelId, SHARED_ROOM_ID)
    let room = latestStoredRoom(id) || getLocalRoom(id)
    if (!room) room = { id, meta, players: {}, game, pieces: {}, pieceTargets: {}, chat: [] }
    room.players ||= {}
    if (room.game?.status === 'waiting') {
      room.game = { ...room.game, ...game, progress: Number(room.game.progress) || 0, elapsedSeconds: Number(room.game.elapsedSeconds) || 0 }
    }
    if (room.meta?.status === 'waiting') Object.assign(room.meta, { status: 'playing', updatedAt: now })
    const active = Object.values(room.players || {}).filter((entry) => entry.uid === user.uid || now - Number(entry.lastSeenAt || entry.joinedAt || 0) < STALE_MS)
    if (!room.players[user.uid] && active.length >= SHARED_MAX_PLAYERS) throw new Error('Both seats at this table are already taken.')
    for (const [uid, entry] of Object.entries(room.players || {})) {
      if (uid !== user.uid && now - Number(entry.lastSeenAt || entry.joinedAt || 0) >= STALE_MS) delete room.players[uid]
    }
    room.players[user.uid] = player
    room.meta.permanent = true
    room.meta.tableCode = tableCode
    room.meta.ownerId ||= user.uid
    setLocalRoom(id, room)
    persistLocalRooms()
    rememberLocalTable(user, tableCode)
    publishLocal(id, { type: 'player', player })
    return room
  }

  const joined = await joinSharedTableClient({ user, player, tableCode, levelId: selectedLevelId, activateLevel, preferLevel })

  const playerRef = ref(database, `rooms/${joined.id}/players/${user.uid}`)
  try {
    await onDisconnect(playerRef).remove()
    return { id: joined.id, meta: joined.meta, players: { [user.uid]: joined.player }, game: joined.game }
  } catch (error) {
    await remove(playerRef).catch(() => { })
    throw error
  }
}

// Counts play time only while someone has the puzzle open. Both clients may call
// this; the transaction only applies it when ~10s have passed since the last tick.

export async function tickSharedClock(roomId) {
  const apply = (game) => {
    const now = Date.now()
    const gap = (now - (Number(game.tickAt) || now)) / 1000
    if (game.status !== 'playing' || gap < 8) return null
    return { ...game, elapsedSeconds: (Number(game.elapsedSeconds) || 0) + Math.round(Math.min(gap, 15)), tickAt: now }
  }
  if (persistence.isRemote) {
    await runTransaction(ref(database, `rooms/${roomId}/game`), (current) => (current ? (apply(current) || undefined) : current))
    return
  }
  const room = getLocalRoom(roomId)
  const next = room && apply(room.game)
  if (!next) return
  room.game = next
  persistLocalRooms()
  publishLocal(roomId, { type: 'game', game: room.game })
}

export async function createRoom({ user, displayName, levelId, isPublic = false }) {
  const id = persistence.isRemote ? push(ref(database, 'rooms')).key : localRoomId()
  const player = makePlayer(user, displayName)
  const code = newTableCode()
  const room = {
    id,
    meta: {
      roomCode: code,
      hostId: user.uid,
      multiplayerEnabled: canPlayMultiplayer(user),
      levelId,
      status: 'waiting',
      isPublic,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      title: 'A little puzzle room',
    },
    players: { [user.uid]: player },
    game: { progress: 0, levelId, startedAt: null, pausedAt: null, completedAt: null },
    pieces: {},
    pieceTargets: {},
    chat: [],
  }

  if (!persistence.isRemote) {
    setLocalRoom(id, room)
    persistLocalRooms()
    return room
  }

  const codeRef = ref(database, `roomCodes/${code}`)
  const reservation = await runTransaction(codeRef, (current) => (current == null ? id : undefined))
  if (!reservation.committed) throw new Error('Could not reserve a room code. Try again.')

  const metaRef = ref(database, `rooms/${id}/meta`)
  const playerRef = ref(database, `rooms/${id}/players/${user.uid}`)
  const gameRef = ref(database, `rooms/${id}/game`)
  try {
    await set(metaRef, room.meta)
    await set(playerRef, player)
    await set(gameRef, room.game)
    await onDisconnect(playerRef).remove()
    return room
  } catch (error) {
    await Promise.allSettled([remove(playerRef), remove(gameRef)])
    await Promise.allSettled([remove(codeRef)])
    await Promise.allSettled([remove(metaRef)])
    throw error
  }
}

export async function joinRoom({ code, user, displayName, resumeOwned = false }) {
  const normalizedCode = normalizeTableCode(code)
  if (!normalizedCode) throw new Error('Enter a valid 6-character room code.')
  if (!user?.uid) throw new Error('Sign in with an account before joining a room.')
  if (!resumeOwned) await throttleJoinAttempt(user, normalizedCode)

  if (!persistence.isRemote) {
    const room = findLocalRoomByRoomCode(normalizedCode)
    if (!room) throw new Error('No local room has that code.')
    if (!canPlayMultiplayer(user)
      && !(resumeOwned && room.meta.hostId === user.uid && room.meta.multiplayerEnabled === false)) {
      throw new Error('Sign in with an account to join multiplayer. Guests can reopen only their own solo room.')
    }
    if (canPlayMultiplayer(user) && room.meta.multiplayerEnabled === false
      && !(resumeOwned && room.meta.hostId === user.uid)) {
      throw new Error('This room is a private solo save.')
    }
    if (room.meta.status === 'completed' || room.game.status === 'completed') throw new Error('That room is no longer available.')
    room.players[user.uid] = makePlayer(user, displayName)
    if (room.meta.status === 'closed') room.meta.status = room.game.status || 'waiting'
    if (!room.players[room.meta.hostId]) room.meta.hostId = user.uid
    room.meta.updatedAt = Date.now()
    persistLocalRooms()
    publishLocal(room.id, { type: 'meta', meta: room.meta })
    publishLocal(room.id, { type: 'player', player: room.players[user.uid] })
    return room
  }

  const joined = await joinRoomClient({ code: normalizedCode, user, displayName: displayName || user.displayName || 'Puzzle Pal', resumeOwned })

  const playerRef = ref(database, `rooms/${joined.id}/players/${user.uid}`)
  try {
    await onDisconnect(playerRef).remove()
    const [metaSnapshot, gameSnapshot] = await Promise.all([
      get(ref(database, `rooms/${joined.id}/meta`)),
      get(ref(database, `rooms/${joined.id}/game`)),
    ])
    return { id: joined.id, meta: metaSnapshot.val(), players: { [user.uid]: joined.player }, game: gameSnapshot.val() || {} }
  } catch (error) {
    await remove(playerRef).catch(() => { })
    throw error
  }
}

export async function setRoomStatus(roomId, status, user) {
  const now = Date.now()
  if (persistence.isRemote) {
    const gameRef = ref(database, `rooms/${roomId}/game`)
    const currentSnapshot = await get(gameRef)
    const current = currentSnapshot.val() || {}
    if (status === 'completed' && current.status === 'completed') return   // both players may call this
    const elapsedBefore = Number(current.elapsedSeconds) || 0
    const activeSince = Number(current.resumedAt || current.startedAt) || now
    const elapsedSeconds = current.shared ? elapsedBefore
      : status === 'paused' || status === 'completed'
        ? elapsedBefore + Math.max(0, Math.floor((now - activeSince) / 1000))
        : current.status === 'paused' ? elapsedBefore : 0
    const patch = {
      status,
      updatedAt: now,
      elapsedSeconds,
      ...(status === 'playing' ? {
        startedAt: current.status === 'paused' ? current.startedAt : now,
        sessionId: current.status === 'paused' ? current.sessionId : `${now}-${Math.random().toString(36).slice(2, 8)}`,
        resumedAt: now,
        tickAt: now,
        pausedAt: null,
        completedAt: null,
      } : {}),
      ...(status === 'paused' ? { pausedAt: now, resumedAt: null } : {}),
      ...(status === 'completed' ? { completedAt: now, resumedAt: null } : {}),
    }
    await update(ref(database, `rooms/${roomId}/meta`), patch)
    await update(gameRef, patch)
    return
  }

  const room = getLocalRoom(roomId)
  if (!canManageRoom(room, user)) throw new Error('Only a table member can control the game.')
  const current = room.game || {}
  const elapsedBefore = Number(current.elapsedSeconds) || 0
  const activeSince = Number(current.resumedAt || current.startedAt) || now
  const elapsedSeconds = status === 'paused' || status === 'completed'
    ? elapsedBefore + Math.max(0, Math.floor((now - activeSince) / 1000))
    : current.status === 'paused' ? elapsedBefore : 0
  const patch = {
    status,
    updatedAt: now,
    elapsedSeconds,
    ...(status === 'playing' ? {
      startedAt: current.status === 'paused' ? current.startedAt : now,
      sessionId: current.status === 'paused' ? current.sessionId : `${now}-${Math.random().toString(36).slice(2, 8)}`,
      resumedAt: now,
      pausedAt: null,
      completedAt: null,
    } : {}),
    ...(status === 'paused' ? { pausedAt: now, resumedAt: null } : {}),
    ...(status === 'completed' ? { completedAt: now, resumedAt: null } : {}),
  }
  Object.assign(room.meta, patch)
  Object.assign(room.game, patch)
  persistLocalRooms()
  publishLocal(roomId, { type: 'meta', meta: room.meta })
  publishLocal(roomId, { type: 'game', game: room.game })
}

export async function sendRoomMessage(roomId, user, text) {
  const body = text.trim().slice(0, 240)
  if (!body) return
  if (!user?.uid) throw new Error('Sign in before sending a room message.')
  const attemptKey = `${roomId}:${user.uid}`
  const now = Date.now()
  const previous = localChatAttempts.get(attemptKey) || 0
  if (now - previous < CHAT_RATE_LIMIT_MS) throw new Error('Please wait before sending another message.')
  localChatAttempts.set(attemptKey, now)
  const message = {
    uid: user.uid,
    displayName: user.displayName || 'Puzzle Pal',
    photoURL: user.photoURL || null,
    text: body,
    createdAt: Date.now(),
  }

  if (!persistence.isRemote) {
    const room = getLocalRoom(roomId)
    if (!room) return
    const localMessage = { id: crypto.randomUUID(), ...message }
    room.chat.push(localMessage)
    room.chat = room.chat.slice(-60)
    persistLocalRooms()
    publishLocal(roomId, { type: 'message', message: localMessage })
    return
  }

  const messageRef = push(ref(database, `rooms/${roomId}/chat`))
  const throttleRef = ref(database, `rooms/${roomId}/chatThrottle/${user.uid}`)
  const throttle = await runTransaction(throttleRef, (current) => {
    if (now - (Number(current?.sentAt) || 0) < CHAT_RATE_LIMIT_MS) return
    return { sentAt: now, messageId: messageRef.key }
  })
  if (!throttle.committed) throw new Error('Please wait before sending another message.')
  message.createdAt = throttle.snapshot.child('sentAt').val()
  await set(messageRef, message)
}

export async function leaveRoom(roomId, user) {
  if (persistence.isRemote) {
    const metaRef = ref(database, `rooms/${roomId}/meta`)
    const [metaSnapshot, playersSnapshot, gameSnapshot] = await Promise.all([
      get(metaRef),
      get(ref(database, `rooms/${roomId}/players`)),
      get(ref(database, `rooms/${roomId}/game`)),
    ])
    const meta = metaSnapshot.val()
    const game = gameSnapshot.val()
    const remaining = Object.values(playersSnapshot.val() || {})
      .filter((player) => player.uid !== user.uid)
      .sort((a, b) => a.joinedAt - b.joinedAt)
    if (remaining.length === 0 && game?.status === 'playing') {
      await setRoomStatus(roomId, 'paused', user).catch(() => { })
    }
    if (meta?.hostId === user.uid && meta?.permanent !== true && remaining.length > 0) {
      await update(metaRef, {
        hostId: remaining[0].uid,
        updatedAt: Date.now(),
      })
    }
    await remove(ref(database, `rooms/${roomId}/players/${user.uid}`))
    return
  }

  const room = getLocalRoom(roomId)
  if (!room) return
  const remainingCount = Object.keys(room.players || {}).filter((uid) => uid !== user.uid).length
  if (remainingCount === 0 && room.game?.status === 'playing') {
    await setRoomStatus(roomId, 'paused', user).catch(() => { })
  }
  delete room.players[user.uid]
  const remaining = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt)
  if (room.meta.hostId === user.uid && room.meta.permanent !== true) room.meta.hostId = remaining[0]?.uid || user.uid
  room.meta.updatedAt = Date.now()
  persistLocalRooms()
  publishLocal(roomId, { type: 'player-left', uid: user.uid })
}
