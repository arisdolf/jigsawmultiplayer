import { onChildAdded, onChildChanged, onChildRemoved, onValue, get, ref } from 'firebase/database'

import { database } from '../../../shared/services/firebase'

import { persistence } from '../../../shared/services/persistenceAdapter'

import { addLocalSubscriber, applyLocalEvent, closeLocalChannel, getLocalRoom, latestStoredRoom, localChannel, removeLocalSubscriber, setLocalRoom } from './localRoomStore'

export function subscribeRoom(roomId, onEvent) {
  if (!persistence.isRemote) {
    const channel = localChannel(roomId)
    const handleMessage = (channelEvent) => {
      const event = channelEvent.data
      if (event.type === 'puzzle-ready') {
        const latest = latestStoredRoom(roomId)
        if (latest) {
          setLocalRoom(roomId, latest)
          onEvent({ type: 'snapshot', room: latest })
        }
        return
      }
      applyLocalEvent(roomId, event)
      onEvent(event)
    }
    addLocalSubscriber(roomId, onEvent)
    const updateRoom = () => {
      const room = getLocalRoom(roomId)
      if (room) onEvent({ type: 'snapshot', room })
    }
    channel?.addEventListener('message', handleMessage)
    updateRoom()
    return () => {
      channel?.removeEventListener('message', handleMessage)
      closeLocalChannel(roomId, channel)
      removeLocalSubscriber(roomId, onEvent)
    }
  }

  const roomPath = `rooms/${roomId}`
  const unsubscribers = []
  const base = ref(database, `${roomPath}/meta`)
  const players = ref(database, `${roomPath}/players`)
  const game = ref(database, `${roomPath}/game`)
  const pieces = ref(database, `${roomPath}/pieces`)
  const chat = ref(database, `${roomPath}/chat`)

  let piecesLoaded = false
  let loadingPieces = false
  let expectedPieceCount = 0
  let loadedPieceIds = new Set()
  let pendingPieceEvents = []
  let disposed = false
  let mismatchRetries = 0
  let loadRetries = 0
  let retryTimer = 0
  const applyPieceEventToCount = (event) => {
    if (event.type === 'piece-removed') loadedPieceIds.delete(event.id)
    else if (event.type === 'piece') loadedPieceIds.add(event.piece.id)
  }
  const emitPieceEvent = (event) => {
    if (!piecesLoaded || loadingPieces) pendingPieceEvents.push(event)
    else {
      applyPieceEventToCount(event)
      onEvent(event)
    }
  }
  const schedulePieceLoadRetry = () => {
    if (disposed || retryTimer || loadRetries >= 5) return
    const delay = Math.min(5000, 500 * (2 ** Math.min(loadRetries, 3)))
    loadRetries += 1
    retryTimer = setTimeout(() => {
      retryTimer = 0
      void loadPieces()
    }, delay)
  }
  const loadPieces = async () => {
    if (loadingPieces || disposed) return
    loadingPieces = true
    try {
      const snapshot = await get(pieces)
      if (disposed) return
      const rawPieces = snapshot.val() || {}
      const value = Object.fromEntries(Object.entries(rawPieces).map(([id, piece]) => [id, { ...piece, id }]))
      loadedPieceIds = new Set(Object.keys(value))
      piecesLoaded = true
      loadRetries = 0
      if (retryTimer) clearTimeout(retryTimer)
      retryTimer = 0
      onEvent({ type: 'pieces-snapshot', pieces: value })
      const queued = pendingPieceEvents
      pendingPieceEvents = []
      queued.forEach((event) => {
        applyPieceEventToCount(event)
        onEvent(event)
      })
    } catch (error) {
      if (!disposed) {
        console.warn('Could not load room pieces', error)
        schedulePieceLoadRetry()
      }
    } finally {
      loadingPieces = false
      if (!disposed && piecesLoaded && expectedPieceCount > loadedPieceIds.size && mismatchRetries < 1 && !retryTimer) {
        mismatchRetries += 1
        void loadPieces()
      } else if (expectedPieceCount <= loadedPieceIds.size) mismatchRetries = 0
    }
  }

  unsubscribers.push(onValue(base, (snapshot) => onEvent({ type: 'meta', meta: snapshot.val() })))
  unsubscribers.push(onChildAdded(players, (snapshot) => onEvent({ type: 'player', player: snapshot.val() })))
  unsubscribers.push(onChildChanged(players, (snapshot) => onEvent({ type: 'player', player: snapshot.val() })))
  unsubscribers.push(onChildRemoved(pieces, (snapshot) => emitPieceEvent({ type: 'piece-removed', id: snapshot.key })))
  unsubscribers.push(onChildRemoved(players, (snapshot) => onEvent({ type: 'player-left', uid: snapshot.key })))
  unsubscribers.push(onValue(game, (snapshot) => {
    const value = snapshot.val() || {}
    expectedPieceCount = Number(value.pieceCount) || 0
    onEvent({ type: 'game', game: value })
    if (expectedPieceCount > loadedPieceIds.size) void loadPieces()
  }))
  unsubscribers.push(onValue(ref(database, '.info/connected'), (snapshot) => {
    if (snapshot.val() !== true || piecesLoaded) return
    loadRetries = 0
    void loadPieces()
  }))
  unsubscribers.push(onChildChanged(pieces, (snapshot) => emitPieceEvent({ type: 'piece', piece: { id: snapshot.key, ...snapshot.val() } })))
  unsubscribers.push(onChildAdded(chat, (snapshot) => onEvent({ type: 'message', message: { id: snapshot.key, ...snapshot.val() } })))
  void loadPieces()
  return () => {
    disposed = true
    if (retryTimer) clearTimeout(retryTimer)
    pendingPieceEvents = []
    unsubscribers.forEach((unsubscribe) => unsubscribe())
  }
}

export function subscribeConnectionStatus(onChange) {
  if (!persistence.isRemote) {
    onChange(true)
    return () => { }
  }
  return onValue(
    ref(database, '.info/connected'),
    (snapshot) => onChange(snapshot.val() === true),
    () => onChange(false),
  )
}
