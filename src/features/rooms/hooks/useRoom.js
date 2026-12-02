import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createRoom,
  initializePuzzle,
  joinRoom,
  leaveRoom,
  lockPiece,
  movePiece,
  recordCompletion,
  resetRoomPuzzle,
  releasePiece,
  sendRoomMessage,
  setRoomStatus,
  subscribeRoom,
  movePieces,
  moveGroup,
  releasePieces,
  enterSharedRoom,
  heartbeatShared,
  isSharedRoomId,
  recordSharedCompletion,
  subscribeConnectionStatus,
  tickSharedClock
} from '../services/roomService'
import { playSound } from '../../../shared/services/audioManager'

const emptyRoom = { id: null, meta: null, players: [], game: {}, chat: [] }




export function useRoom(roomId, user) {
  const userId = user?.uid
  const userRef = useRef(user)
  useEffect(() => { userRef.current = user }, [user])

const enterShared = useCallback((options) => enterSharedRoom({ ...options, user: options.user || userRef.current }), [])
const completeShared = useCallback((details) => recordSharedCompletion({ ...details, roomId }), [roomId])
const tickClock = useCallback(() => tickSharedClock(roomId), [roomId])
const create = useCallback((options) => createRoom({ ...options, user: options.user || userRef.current }), [])
const join = useCallback((options) => joinRoom({ ...options, user: options.user || userRef.current }), [])
const leave = useCallback(() => leaveRoom(roomId, userRef.current), [roomId])
const controlStatus = useCallback((status) => setRoomStatus(roomId, status, userRef.current), [roomId])
const prepare = useCallback((pieces) => initializePuzzle(roomId, pieces, userRef.current), [roomId])
const reset = useCallback((levelId) => resetRoomPuzzle(roomId, levelId, userRef.current), [roomId])
const message = useCallback((text) => sendRoomMessage(roomId, userRef.current, text), [roomId])
const complete = useCallback((details) => recordCompletion({ ...details, roomId }), [roomId])

  const [stateRoomId, setStateRoomId] = useState(roomId)
  const [room, setRoom] = useState(emptyRoom)
  const [placedCount, setPlacedCount] = useState(0)
  const [activities, setActivities] = useState([])
  const [connected, setConnected] = useState(null)
  const [pieceWriteFailure, setPieceWriteFailure] = useState(null)
  const pieceWriteSequence = useRef(0)
  const piecesRef = useRef({})
  const pieceListeners = useRef(new Set())

  if (stateRoomId !== roomId) {
    setStateRoomId(roomId)
    setRoom(emptyRoom)
    setPlacedCount(0)
    setActivities([])
  }

  const runPieceWrite = useCallback(async (write) => {
    const sequence = ++pieceWriteSequence.current
    try {
      const result = await write()
      if (sequence === pieceWriteSequence.current && result !== false) setPieceWriteFailure(null)
      return result
    } catch {
      if (sequence === pieceWriteSequence.current) {
        setPieceWriteFailure({
          roomId,
          message: 'Piece changes could not sync. Reconnect and try again.',
        })
      }
      return false
    }
  }, [roomId])

  const acquirePiece = useCallback((piece) => runPieceWrite(() => lockPiece(roomId, piece, userRef.current)), [roomId, runPieceWrite])
  const move = useCallback((pieceId, x, y) => runPieceWrite(() => movePiece(roomId, pieceId, x, y, userRef.current)), [roomId, runPieceWrite])
  const release = useCallback((pieceId, placement) => runPieceWrite(() => releasePiece(roomId, pieceId, placement, userRef.current)), [roomId, runPieceWrite])
  const moveMany = useCallback((items, options) => runPieceWrite(() => movePieces(roomId, items, userRef.current, options)), [roomId, runPieceWrite])
  const moveGroupOffset = useCallback((groupId, offsetX, offsetY, revision) => runPieceWrite(() => moveGroup(roomId, groupId, offsetX, offsetY, revision, userRef.current)), [roomId, runPieceWrite])
  const releaseMany = useCallback(async (items) => {
    const write = () => releasePieces(roomId, items, userRef.current)
    const result = await runPieceWrite(write)
    if (result !== false) return result
    await new Promise((resolve) => window.setTimeout(resolve, 300))
    return runPieceWrite(write)
  }, [roomId, runPieceWrite])

  useEffect(() => subscribeConnectionStatus(setConnected), [])
  useEffect(() => {
    piecesRef.current = {}

    if (!roomId) return undefined

    let previousPlayerIds = new Set()
    const unsubscribe = subscribeRoom(roomId, (event) => {
      if (event.type === 'snapshot') {
        const snapshot = event.room
        piecesRef.current = snapshot.pieces || {}
        const players = Object.values(snapshot.players || {})
        previousPlayerIds = new Set(players.map((player) => player.uid))
        setPlacedCount(Object.values(piecesRef.current).filter((piece) => piece.placed).length)
        setActivities(Object.values(piecesRef.current)
          .filter((piece) => piece.placed)
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, 6)
          .map((piece) => ({ id: piece.id, uid: piece.placedBy, at: piece.updatedAt })))
        setRoom({
          id: snapshot.id,
          meta: snapshot.meta,
          players,
          game: snapshot.game || {},
          chat: snapshot.chat || [],
        })
        pieceListeners.current.forEach((listener) => listener({ type: 'reset', pieces: piecesRef.current }))
        return
      }

      if (event.type === 'pieces-snapshot') {
        piecesRef.current = event.pieces || {}
        const pieces = Object.values(piecesRef.current)
        setPlacedCount(pieces.filter((piece) => piece.placed).length)
        setActivities(pieces
          .filter((piece) => piece.placed)
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, 6)
          .map((piece) => ({ id: piece.id, uid: piece.placedBy, at: piece.updatedAt })))
        pieceListeners.current.forEach((listener) => listener({ type: 'reset', pieces: piecesRef.current }))
        return
      }

      if (event.type === 'meta') {
        setRoom((current) => ({ ...current, id: roomId, meta: event.meta }))
      } else if (event.type === 'game') {
        setRoom((current) => ({ ...current, game: event.game || {} }))
      } else if (event.type === 'player') {
        const player = event.player
        if (player?.uid && !previousPlayerIds.has(player.uid)) {
          if (previousPlayerIds.size > 0) playSound('join')
          previousPlayerIds.add(player.uid)
        }
        setRoom((current) => ({
          ...current,
          players: [...current.players.filter((member) => member.uid !== player?.uid), player].filter(Boolean),
        }))
      } else if (event.type === 'player-left') {
        previousPlayerIds.delete(event.uid)
        playSound('leave')
        setRoom((current) => ({ ...current, players: current.players.filter((player) => player.uid !== event.uid) }))
      } else if (event.type === 'piece') {
        const previous = piecesRef.current[event.piece.id]
        piecesRef.current[event.piece.id] = event.piece
        if (previous && previous.placed !== event.piece.placed) {
          setPlacedCount((count) => Math.max(0, count + (event.piece.placed ? 1 : -1)))
        } else if (!previous && event.piece.placed) {
          setPlacedCount((count) => count + 1)
        }
        if (event.piece.placed && !previous?.placed) {
          setActivities((current) => [{ id: event.piece.id, uid: event.piece.placedBy, at: event.piece.updatedAt }, ...current].slice(0, 6))
        }
        pieceListeners.current.forEach((listener) => listener({ type: 'piece', piece: event.piece }))
      } else if (event.type === 'piece-removed') {
        const removed = piecesRef.current[event.id]
        delete piecesRef.current[event.id]
        if (removed?.placed) setPlacedCount((count) => Math.max(0, count - 1))
        setActivities((current) => current.filter((item) => item.id !== event.id))
        pieceListeners.current.forEach((listener) => listener({ type: 'piece-removed', id: event.id }))
      } else if (event.type === 'message') {
        setRoom((current) => current.chat.some((message) => message.id === event.message.id)
          ? current
          : { ...current, chat: [...current.chat, event.message].slice(-60) })
      }
    })

    return unsubscribe
  }, [roomId])

  const subscribePieces = useCallback((listener) => {
    pieceListeners.current.add(listener)
    listener({ type: 'reset', pieces: piecesRef.current })
    return () => pieceListeners.current.delete(listener)
  }, [])

  useEffect(() => {
    if (!roomId || !userId || !isSharedRoomId(roomId)) return undefined
    const beat = () => heartbeatShared(roomId, { uid: userId }).catch(() => { })
    beat()
    const timer = setInterval(beat, 20000)
    return () => clearInterval(timer)
  }, [roomId, userId])

 

  return {
    room,
    connected,
    pieceWriteError: pieceWriteFailure?.roomId === roomId ? pieceWriteFailure.message : '',
    piecesRef,
    placedCount,
    activities,
    subscribePieces,
    create,
    join,
    leave,
    controlStatus,
    prepare,
    reset,
    acquirePiece,
    move,
    release,
    message,
    complete,
    moveMany,
    moveGroup: moveGroupOffset,
    releaseMany,
    enterShared, completeShared, tickClock,
  }
}


