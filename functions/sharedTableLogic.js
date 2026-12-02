export const TABLE_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/

export function isAccountAuth(auth) {
  const provider = auth?.token?.firebase?.sign_in_provider
  return Boolean(auth?.uid && provider && provider !== 'anonymous')
}

export function sharedRoomId(code, levelId, prefix = 'our-table') {
  const normalizedCode = String(code ?? '').trim().toUpperCase()
  if (!TABLE_CODE_PATTERN.test(normalizedCode)) throw new TypeError('A valid table code is required.')
  if (levelId == null || levelId === '') throw new TypeError('A puzzle level is required.')
  const roomPrefix = String(prefix || 'our-table')
  if (!/^[A-Za-z0-9_-]{1,48}$/.test(roomPrefix)) throw new TypeError('A valid table prefix is required.')
  const encodedLevelId = Array.from(String(levelId), (character) => character.codePointAt(0).toString(16)).join('-')
  return `${roomPrefix}-${normalizedCode}-p-${encodedLevelId || 'empty'}`
}

export function resolveSharedLevelId(requestedLevelId, activeLevelId, preferActive = false) {
  if (preferActive && activeLevelId) return activeLevelId
  return requestedLevelId || activeLevelId || null
}

export function canJoinRoom({ auth, meta, hostIsAccount = false, resumeOwned = false, players = {} } = {}) {
  if (!auth?.uid || !meta) return false

  if (meta.multiplayerEnabled !== false) {
    return isAccountAuth(auth) && hostIsAccount
  }

  if (!resumeOwned || meta.hostId !== auth.uid) return false
  if (isAccountAuth(auth)) return true

  return Boolean(players[auth.uid] && Object.keys(players).every((uid) => uid === auth.uid))
}

export function canManageSharedRoom({ auth, meta, players = {} } = {}) {
  return Boolean(meta?.permanent === true && isAccountAuth(auth) && players[auth.uid])
}

export function reserveSharedSeat(players = {}, player, now, maxPlayers, staleMs) {
  if (!player?.uid) return null

  const nextPlayers = {}
  const removedUids = []
  const staleBefore = now - staleMs

  for (const [uid, current] of Object.entries(players)) {
    if (uid !== player.uid && Number(current?.lastSeenAt || 0) < staleBefore) {
      removedUids.push(uid)
      continue
    }
    nextPlayers[uid] = current
  }

  const isMember = Boolean(nextPlayers[player.uid])
  if (!isMember && Object.keys(nextPlayers).length >= maxPlayers) return null

  nextPlayers[player.uid] = { ...nextPlayers[player.uid], ...player, lastSeenAt: now }
  return { players: nextPlayers, removedUids }
}

export function startSharedGame(game = {}, now, sessionId) {
  if (game.status === 'playing' || game.status === 'paused' || game.status === 'completed') return game
  return {
    ...game,
    status: 'playing',
    startedAt: now,
    resumedAt: now,
    tickAt: now,
    pausedAt: null,
    completedAt: null,
    sessionId,
  }
}

export function sharedHistoryId(roomId, sessionId) {
  return `${roomId}_${sessionId}`.replace(/[.#$/[\]]/g, '_')
}
