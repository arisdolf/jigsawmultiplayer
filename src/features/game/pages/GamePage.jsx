import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, CircleHelp, Clock3, Image, Lightbulb, Map as MapIcon, MessageCircle, Move, Pause, Play, RotateCw, Share2, Sparkles, Trophy, UsersRound, X, Maximize2, Minimize2, Combine, ScanLine } from 'lucide-react'
import Avatar from '../../../shared/components/Avatar'
import BoardOnboarding from '../components/BoardOnboarding'
import ChatPanel from '../../rooms/components/ChatPanel'
import Modal from '../../../shared/components/Modal'
import PuzzleBoard from '../components/PuzzleBoard'
import PuzzleImage from '../components/PuzzleImage'
import { IMAGE_ERROR_PLACEHOLDER, setImageFallback } from '../../../shared/utils/imageFallback'
import { ACHIEVEMENT_NAMES } from '../../../shared/utils/progress'
import { formatElapsedTime, normalizeRotation } from '../utils/puzzlePresentation'
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap'
import { trackEvent } from '../../../shared/services/analytics'
import '../styles/pages/GamePage.css'
import '../styles/pages/GamePage.mobile.css'
import '../styles/pages/GamePage.landscape.css'

function currentElapsed(game, now = Date.now()) {
  const saved = Number(game.elapsedSeconds) || 0
  if (game.status !== 'playing') return saved
  if (game.shared) return saved + Math.min(15, Math.max(0, Math.floor((now - (Number(game.tickAt) || now)) / 1000)))
  const started = Number(game.resumedAt || game.startedAt) || now
  return saved + Math.max(0, Math.floor((now - started) / 1000))
}
export default function GamePage({ roomControl, level, user, audio, onLeave, onReturnFromGame, onShare, onNextLevel, onCompletionSaved, shared = false }) {
  const { room, placedCount, activities, tickClock, controlStatus, complete, completeShared, subscribePieces } = roomControl
  const { playSound } = audio
  const host = shared || room.meta?.hostId === user?.uid
  const status = room.game.status || room.meta?.status || 'waiting'
  const [referenceVisible, setReferenceVisible] = useState(false)
  const [referenceOpacity, setReferenceOpacity] = useState(16)
  const [referenceWindowOpen, setReferenceWindowOpen] = useState(false)
  const [referencePosition, setReferencePosition] = useState({ x: 12, y: 12 })
  const [referenceSize, setReferenceSize] = useState({ width: 256, height: 220 })
  const [boardReady, setBoardReady] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [confirmExit, setConfirmExit] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [savingCompletion, setSavingCompletion] = useState(false)
  const [earnedAchievements, setEarnedAchievements] = useState([])
  const [completionAttempt, setCompletionAttempt] = useState(0)
  const [completionError, setCompletionError] = useState('')
  const [completionOrientationState, setCompletionOrientationState] = useState({ key: null, orientation: 'landscape' })
  const completionImageKey = `${level?.imageURL || ''}:${level?.imageRotation || 0}:${level?.pieceCount || 0}`
  const completionOrientation = completionOrientationState.key === completionImageKey
    ? completionOrientationState.orientation
    : 'landscape'
  const [actualPiecesState, setActualPiecesState] = useState({ levelId: null, count: 0 })
  const actualPieces = actualPiecesState.levelId === level?.id ? actualPiecesState.count : 0
  const totalPieces = actualPieces || Number(level?.pieceCount || 0)
  const gameClockStatus = room.game.status
  const gameClockElapsed = room.game.elapsedSeconds
  const gameClockShared = room.game.shared
  const gameClockTickAt = room.game.tickAt
  const gameClockResumedAt = room.game.resumedAt
  const gameClockStartedAt = room.game.startedAt
  const gameClock = useMemo(() => ({
    status: gameClockStatus,
    elapsedSeconds: gameClockElapsed,
    shared: gameClockShared,
    tickAt: gameClockTickAt,
    resumedAt: gameClockResumedAt,
    startedAt: gameClockStartedAt,
  }), [gameClockStatus, gameClockElapsed, gameClockShared, gameClockTickAt, gameClockResumedAt, gameClockStartedAt])
  const elapsed = currentElapsed(gameClock, nowMs)
  const [chatOpen, setChatOpen] = useState(false)
  const pageRef = useRef(null)
  const boardFrameRef = useRef(null)
  const referenceWindowRef = useRef(null)
  const referenceDragRef = useRef(null)
  const referenceResizeRef = useRef(null)
  const nativeFsRef = useRef(false)
  const releaseFullscreen = useCallback(() => {
    nativeFsRef.current = false
    try { window.screen.orientation?.unlock?.() } catch { /* ignore */ }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { })
  }, [])
  const visibilityPauseRequested = useRef(false)
  const doneScreenRef = useRef(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [edgeOnly, setEdgeOnly] = useState(false)
  const [hintPieceId, setHintPieceId] = useState(null)
  const [minimapVisible, setMinimapVisible] = useState(false)
  const [gatherToken, setGatherToken] = useState(0)
  const completionKey = `${room.id || ''}:${room.game.sessionId || ''}`
  const celebrationKey = `${completionKey}:${resetToken}`
  const completionHandled = useRef('')
  const handleGenerated = useCallback((grid, count) => setActualPiecesState({ levelId: level?.id, count }), [level?.id])
  const currentLevel = level ? { ...level, roomStatus: status } : null
  const isComplete = status === 'completed' || (totalPieces > 0 && placedCount >= totalPieces)
  const progress = totalPieces ? Math.min(100, Math.round((placedCount / totalPieces) * 100)) : 0
  const [initialCompletion, setInitialCompletion] = useState(() => ({
    roomId: room.id,
    sessionId: room.game.sessionId || null,
    resetToken,
    wasComplete: isComplete,
    waitingForSessionId: Boolean(isComplete && !room.game.sessionId),
  }))
  if (initialCompletion.waitingForSessionId) {
    if (room.id !== initialCompletion.roomId || !isComplete) {
      setInitialCompletion((current) => ({ ...current, waitingForSessionId: false }))
    } else if (room.game.sessionId) {
      setInitialCompletion((current) => ({
        ...current,
        sessionId: room.game.sessionId,
        waitingForSessionId: false,
      }))
    }
  }
  const skipCelebration = Boolean(
    isComplete
    && initialCompletion.wasComplete
    && initialCompletion.roomId === room.id
    && initialCompletion.sessionId === (room.game.sessionId || null)
    && initialCompletion.resetToken === resetToken,
  )
  const [celebrationDoneState, setCelebrationDoneState] = useState({ key: null, done: false })
  const celebrationDone = celebrationDoneState.key === celebrationKey && celebrationDoneState.done
  const handleCelebrationEnd = useCallback(() => {
    setCelebrationDoneState({ key: celebrationKey, done: true })
    setFullscreen(false)
    releaseFullscreen()
  }, [celebrationKey, releaseFullscreen])
  const clampReferencePosition = useCallback((x, y) => {
    const board = boardFrameRef.current
    const panel = referenceWindowRef.current
    const maxX = Math.max(8, (board?.clientWidth || 0) - (panel?.offsetWidth || 256) - 8)
    const maxY = Math.max(8, (board?.clientHeight || 0) - (panel?.offsetHeight || 220) - 8)
    return {
      x: Math.max(8, Math.min(x, maxX)),
      y: Math.max(8, Math.min(y, maxY)),
    }
  }, [])

  function startReferenceDrag(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.target.closest?.('button')) return
    const bounds = referenceWindowRef.current?.getBoundingClientRect()
    const boardBounds = boardFrameRef.current?.getBoundingClientRect()
    const board = boardFrameRef.current
    if (!bounds || !boardBounds || !board) return
    referenceDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left - boardBounds.left - board.clientLeft,
      top: bounds.top - boardBounds.top - board.clientTop,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  function moveReferenceDrag(event) {
    const drag = referenceDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    setReferencePosition(clampReferencePosition(
      drag.left + event.clientX - drag.startX,
      drag.top + event.clientY - drag.startY,
    ))
  }

  function stopReferenceDrag(event) {
    if (referenceDragRef.current?.pointerId === event.pointerId) referenceDragRef.current = null
  }

  function startReferenceResize(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const bounds = referenceWindowRef.current?.getBoundingClientRect()
    if (!bounds) return
    referenceResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: bounds.width,
      height: bounds.height,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  function moveReferenceResize(event) {
    const resize = referenceResizeRef.current
    const board = boardFrameRef.current
    if (!resize || resize.pointerId !== event.pointerId || !board) return
    const maxWidth = Math.max(176, board.clientWidth - referencePosition.x - 8)
    const maxHeight = Math.max(164, board.clientHeight - referencePosition.y - 8)
    setReferenceSize({
      width: Math.min(maxWidth, Math.max(176, resize.width + event.clientX - resize.startX)),
      height: Math.min(maxHeight, Math.max(164, resize.height + event.clientY - resize.startY)),
    })
  }

  function stopReferenceResize(event) {
    if (referenceResizeRef.current?.pointerId === event.pointerId) referenceResizeRef.current = null
  }

  function resizeReferenceByKeyboard(event) {
    const step = event.shiftKey ? 32 : 16
    const offset = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key]
    const board = boardFrameRef.current
    if (!offset || !board) return
    event.preventDefault()
    const maxWidth = Math.max(176, board.clientWidth - referencePosition.x - 8)
    const maxHeight = Math.max(164, board.clientHeight - referencePosition.y - 8)
    setReferenceSize((size) => ({
      width: Math.min(maxWidth, Math.max(176, size.width + offset[0])),
      height: Math.min(maxHeight, Math.max(164, size.height + offset[1])),
    }))
  }

  function moveReferenceByKeyboard(event) {
    const step = event.shiftKey ? 32 : 16
    const offset = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key]
    if (!offset) return
    event.preventDefault()
    setReferencePosition((position) => clampReferencePosition(position.x + offset[0], position.y + offset[1]))
  }

  useEffect(() => {
    if (!referenceWindowOpen) return undefined
    const keepReferenceInView = () => setReferencePosition((position) => clampReferencePosition(position.x, position.y))
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(keepReferenceInView)
    if (boardFrameRef.current) observer?.observe(boardFrameRef.current)
    if (referenceWindowRef.current) observer?.observe(referenceWindowRef.current)
    window.addEventListener('resize', keepReferenceInView)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', keepReferenceInView)
    }
  }, [clampReferencePosition, referenceWindowOpen])

  function toggleReferenceWindow() {
    if (!referenceWindowOpen) {
      const board = boardFrameRef.current
      setReferencePosition(clampReferencePosition(
        Math.max(8, (board?.clientWidth || 284) - 272),
        Math.max(8, (board?.clientHeight || 240) - 232),
      ))
    }
    setReferenceWindowOpen((open) => !open)
  }
  const celebrate = isComplete && !skipCelebration
  const showCompletion = isComplete && (skipCelebration || celebrationDone)
  useFocusTrap(showCompletion && !fullscreen, doneScreenRef, { onEscape: onReturnFromGame })
  useEffect(() => {
    if (!shared || status !== 'playing' || isComplete) return undefined
    const timer = window.setInterval(() => tickClock().catch(() => { }), 5000)
    return () => window.clearInterval(timer)
  }, [shared, status, isComplete, tickClock])

  const playerCount = room.players.length
  useEffect(() => {
    if (shared || status !== 'playing' || playerCount > 1) return undefined
    const pauseSoloTimer = () => {
      if (visibilityPauseRequested.current) return
      visibilityPauseRequested.current = true
      controlStatus('paused').catch((error) => {
        visibilityPauseRequested.current = false
        setCompletionError(error.message || 'Could not pause the solo timer.')
      })
    }
    const pauseWhenHidden = () => {
      if (document.visibilityState === 'hidden') pauseSoloTimer()
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    window.addEventListener('pagehide', pauseSoloTimer)
    pauseWhenHidden()
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden)
      window.removeEventListener('pagehide', pauseSoloTimer)
    }
  }, [shared, status, playerCount, controlStatus])

  useEffect(() => {
    if (status !== 'playing') visibilityPauseRequested.current = false
  }, [status])

  const [placedPieceRecords, setPlacedPieceRecords] = useState([])
  useEffect(() => subscribePieces((event) => {
    setPlacedPieceRecords((current) => {
      if (event.type === 'reset') {
        return Object.entries(event.pieces).flatMap(([id, piece]) => (
          piece.placed && piece.placedBy
            ? [{ id, uid: piece.placedBy, displayName: piece.placedByName }]
            : []
        ))
      }
      if (event.type === 'piece-removed') {
        const next = current.filter((piece) => piece.id !== event.id)
        return next.length === current.length ? current : next
      }
      const piece = event.piece
      const previous = current.find((entry) => entry.id === piece.id)
      if (!piece.placed || !piece.placedBy) {
        return previous ? current.filter((entry) => entry.id !== piece.id) : current
      }
      if (previous?.uid === piece.placedBy && previous.displayName === piece.placedByName) return current
      const next = current.filter((entry) => entry.id !== piece.id)
      next.push({ id: piece.id, uid: piece.placedBy, displayName: piece.placedByName })
      return next
    })
  }), [subscribePieces])

  const contributionCounts = useMemo(() => {
    const counts = {}
    placedPieceRecords.forEach(({ uid }) => { counts[uid] = (counts[uid] || 0) + 1 })
    return counts
  }, [placedPieceRecords])

  const contributors = useMemo(() => {
    const rows = new Map(room.players.map((player) => [player.uid, {
      uid: player.uid,
      displayName: player.displayName || 'Puzzle Pal',
      photoURL: player.photoURL,
      color: player.color,
      piecesPlaced: contributionCounts[player.uid] || 0,
    }]))
    placedPieceRecords.forEach((piece) => {
      const previous = rows.get(piece.uid) || {
        uid: piece.uid,
        displayName: piece.displayName || 'Puzzle Pal',
        photoURL: null,
        piecesPlaced: 0,
      }
      previous.piecesPlaced = contributionCounts[piece.uid] || 0
      if (piece.displayName) previous.displayName = piece.displayName
      rows.set(piece.uid, previous)
    })
    return [...rows.values()].sort((a, b) => b.piecesPlaced - a.piecesPlaced)
  }, [room.players, placedPieceRecords, contributionCounts])

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  async function enterFullscreen() {
    if (showCompletion) return
    setFullscreen(true)
    const el = pageRef.current
    try {
      const request = el?.requestFullscreen || el?.webkitRequestFullscreen
      if (request) { await request.call(el); nativeFsRef.current = true }
      await window.screen.orientation?.lock?.('landscape') // ignored where unsupported (iOS)
    } catch { /* CSS full screen still works */ }
  }

  function exitFullscreen() {
    setFullscreen(false)
    releaseFullscreen()
  }

  // user leaves native full screen with the system gesture / back button
  useEffect(() => {
    const onChange = () => {
      if (nativeFsRef.current && !document.fullscreenElement && !document.webkitFullscreenElement) {
        nativeFsRef.current = false
        setFullscreen(false)
        try { window.screen.orientation?.unlock?.() } catch { /* ignore */ }
      }
    }
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('webkitfullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('webkitfullscreenchange', onChange)
    }
  }, [])

  useEffect(() => {
    document.body.classList.toggle('puzzle-fullscreen', fullscreen)
    return () => document.body.classList.remove('puzzle-fullscreen')
  }, [fullscreen])

  useEffect(() => () => {
    try { window.screen.orientation?.unlock?.() } catch { /* ignore */ }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { })
  }, [])

  useEffect(() => {
    if (!level || !totalPieces || placedCount < totalPieces || completionHandled.current === completionKey) return
    if (!host && status !== 'completed') return // wait for the host to lock in the final time
    completionHandled.current = completionKey
    async function finish() {
      try {
        setSavingCompletion(true)
        setCompletionError('')
        if (fullscreen) {
          setFullscreen(false)
          releaseFullscreen()
        }
        if (host && status !== 'completed') await controlStatus('completed')
        playSound('complete')
        const result = shared
          ? await completeShared({ uid: user.uid, sessionId: room.game.sessionId, level, players: contributors, totalTime: elapsed, placedCount: totalPieces, contributionCounts })
          : await complete({ uid: user.uid, sessionId: room.game.sessionId, levelId: level.id, players: room.players, totalTime: elapsed, placedCount: totalPieces, contributionCounts })
        setEarnedAchievements(result?.achievements || [])
        trackEvent('puzzle_completed', { level_id: level.id, piece_count: totalPieces, elapsed_seconds: elapsed, shared })
          await onCompletionSaved?.()
      } catch (error) {
        setCompletionError(error.message || 'Could not save the completion record.')
      } finally {
        setSavingCompletion(false)
      }
    }
    void finish()
  }, [host, level, shared, contributors, placedCount, completionKey, status, controlStatus, completeShared, complete, room.players, room.game.sessionId, elapsed, contributionCounts, playSound, onCompletionSaved, completionAttempt, user?.uid, totalPieces, fullscreen, releaseFullscreen])

  useEffect(() => {
    if (!boardReady) return
    trackEvent('board_ready', { level_id: level?.id, piece_count: totalPieces })
    if (!localStorage.getItem('jigsawmult-board-onboarding-v1')) {
      localStorage.setItem('jigsawmult-board-onboarding-v1', '1')
    }
  }, [boardReady, level?.id, totalPieces])

  const handleReadyChange = useCallback((ready) => {
    setBoardReady(ready)
    if (ready && !localStorage.getItem('jigsawmult-board-onboarding-v1')) {
      localStorage.setItem('jigsawmult-board-onboarding-v1', '1')
      setShowOnboarding(true)
    }
  }, [])

  async function togglePause() {
    try {
      await roomControl.controlStatus(status === 'paused' ? 'playing' : 'paused')
    } catch (error) {
      setCompletionError(error.message)
    }
  }

  async function restartPuzzle() {
    try {
      setConfirmRestart(false)
      await roomControl.reset(level.id)
      await roomControl.controlStatus('playing')
      setResetToken((value) => value + 1)
      setReferenceVisible(false)
      completionHandled.current = ''
      setCompletionError('')
    } catch (error) {
      setCompletionError(error.message)
    }
  }





  const activitiesWithNames = activities.map((activity) => ({
    ...activity,
    player: room.players.find((player) => player.uid === activity.uid),
  }))

  const imageTurn = normalizeRotation(level?.imageRotation)
  const imageQuarterTurn = imageTurn % 180 !== 0
  const referenceImageStyle = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: imageQuarterTurn ? '100cqh' : '100%',
    height: imageQuarterTurn ? '100cqw' : '100%',
    objectFit: 'contain',
    transform: `translate(-50%, -50%) rotate(${imageTurn}deg)`,
    pointerEvents: 'none',
  }
  function updateCompletionOrientation(aspect) {
    setCompletionOrientationState({
      key: completionImageKey,
      orientation: aspect < 1 ? 'portrait' : 'landscape',
    })
  }

  return (
    <main className={`game-page ${fullscreen ? 'is-fullscreen' : ''}`} ref={pageRef}>
      <header className="game-heading">
        <div className="game-heading-main"><div className="game-puzzle-thumbnail"><img src={level?.imageURL || IMAGE_ERROR_PLACEHOLDER} alt="" onError={setImageFallback} /></div><div><p className="section-eyebrow">LEVEL {String(level?.order || 1).padStart(2, '0')} · {level?.difficulty}</p><h1>{level?.title || 'Shared puzzle'}</h1><div className="game-room-line"><span className="live-dot" /><span>{shared ? 'Our table' : 'Solo table'} · {room.players.length} playing</span>{roomControl.connected === false && <span className="game-sync-indicator" role="status" aria-live="polite">Reconnecting...</span>}</div></div></div>
        <div className="game-players-row" aria-label="Players in this room">{room.players.slice(0, 6).map((player) => <Avatar key={player.uid} player={player} size="md" isHost={room.meta.hostId === player.uid} />)}{room.players.length > 6 && <span className="avatar-overflow">+{room.players.length - 6}</span>}</div>
      </header>

      <div className="game-stat-strip">
        <div className="progress-summary"><div><span>Table progress</span><strong>{progress}%</strong></div><div className="progress-track" role="progressbar" aria-label="Puzzle progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></div><strong>{Math.max(0, totalPieces - placedCount).toLocaleString()}</strong></div>
        <div className="game-stat"><span className="game-stat-icon"><PuzzleGlyph /></span><div><small>Pieces left</small><strong>{Math.max(0, Number(level?.pieceCount || 0) - placedCount).toLocaleString()}</strong></div></div>
        <div className="game-stat"><span className="game-stat-icon timer-icon"><Clock3 size={17} /></span><div><small>Time together</small><strong className="timer-value">{formatElapsedTime(elapsed)}</strong></div></div>
        <div className={`game-state-pill state-${status}`}><span className="live-dot" />{status === 'paused' ? 'On a little break' : status === 'completed' ? 'All together now' : status === 'playing' ? 'In progress' : 'Getting ready'}</div>
      </div>

      <div className="game-content-grid">
        <section className="board-column" aria-label="Shared puzzle board">
          <div className="board-toolbar"><div className="board-toolbar-note"><span className="board-spark"><Sparkles size={15} /></span><span>{status === 'paused' ? 'The table is paused for a moment.' : 'A little more fits every time you look.'}</span></div><div className="board-toolbar-actions">
            <button type="button" className={`board-tool ${referenceVisible ? 'active' : ''}`} aria-pressed={referenceVisible} onClick={() => setReferenceVisible((value) => !value)}><Image size={16} /> Reference</button>
            {referenceVisible && <label className="reference-opacity-control"><span>Opacity</span><input aria-label="Board reference opacity" type="range" min="5" max="70" value={referenceOpacity} onChange={(event) => setReferenceOpacity(Number(event.target.value))} /><output>{referenceOpacity}%</output></label>}
            <button type="button" className={`board-tool ${referenceWindowOpen ? 'active' : ''}`} aria-expanded={referenceWindowOpen} aria-controls="floating-reference-image" onClick={toggleReferenceWindow}><Move size={16} /> Picture</button>
            <button type="button" className={`board-tool board-chat-toggle ${chatOpen ? 'active' : ''}`} aria-expanded={chatOpen} onClick={() => setChatOpen((open) => !open)}><MessageCircle size={16} /> Chat</button>
            <button type="button" className="board-tool" onClick={onShare}><Share2 size={16} /> Share</button>
            <button type="button" className="board-tool" onClick={fullscreen ? exitFullscreen : enterFullscreen}>{fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />} {fullscreen ? 'Exit full screen' : 'Full screen'}</button>
            {level?.allowRotation && <span className="rotation-hint"><RotateCw size={14} /> Rotate pieces</span>}
            <button type="button" className="board-tool" aria-label="How to play" title="How to play" onClick={() => setShowOnboarding(true)}><CircleHelp size={16} /></button>
            {totalPieces >= 100 && (
              <>
                <button
                  type="button"
                  className={`board-tool ${edgeOnly ? 'active' : ''}`}
                  aria-pressed={edgeOnly}
                  title="Show edge pieces only"
                  onClick={() => { setEdgeOnly((v) => !v); trackEvent('large_puzzle_tool_used', { tool: 'edges' }) }}
                >
                  <ScanLine size={16} /> Edges
                </button>
                <button
                  type="button"
                  className={`board-tool ${minimapVisible ? 'active' : ''}`}
                  aria-pressed={minimapVisible}
                  title="Toggle minimap overview"
                  onClick={() => { setMinimapVisible((v) => !v); trackEvent('large_puzzle_tool_used', { tool: 'minimap' }) }}
                >
                  <MapIcon size={15} /> Map
                </button>
                <button
                  type="button"
                  className="board-tool"
                  title="Gather loose pieces neatly beside the board"
                  onClick={() => { setGatherToken((n) => n + 1); trackEvent('large_puzzle_tool_used', { tool: 'gather' }) }}
                >
                  <Combine size={16} /> Gather
                </button>
                <button
                  type="button"
                  className="board-tool"
                  title="Hint: highlight a random unplaced piece for 3 seconds"
                  onClick={() => {
                    const pieces = roomControl.piecesRef?.current
                    if (!pieces) return
                    const loose = [...pieces.values()].filter((p) => !p.placed)
                    if (!loose.length) return
                    const pick = loose[Math.floor(Math.random() * loose.length)]
                    setHintPieceId(pick.id)
                    trackEvent('large_puzzle_tool_used', { tool: 'hint' })
                    setTimeout(() => setHintPieceId(null), 3000)
                  }}
                >
                  <Lightbulb size={15} /> Hint
                </button>
              </>
            )}
            {host && status !== 'completed' && <button type="button" className="board-tool" onClick={togglePause} disabled={!boardReady}>{status === 'paused' ? <Play size={16} /> : <Pause size={16} />}{status === 'paused' ? 'Resume' : 'Pause'}</button>}
            {host && status === 'completed' && <button type="button" className="board-tool" onClick={() => setConfirmRestart(true)}><RotateCw size={16} /> Start again</button>}
            <button type="button" className="board-tool board-exit" onClick={() => setConfirmExit(true)}><X size={16} /> Leave</button>
          </div></div>
          <div className={`board-frame ${status === 'paused' ? 'board-paused' : ''} ${fullscreen ? 'is-fullscreen' : ''}`} ref={boardFrameRef}>
            {currentLevel && <PuzzleBoard
              fullscreen={fullscreen}
              level={currentLevel}
              celebrate={celebrate}
              onCelebrationEnd={handleCelebrationEnd}
              roomControl={roomControl}
              user={user}
              isHost={host}
              players={room.players}
              resetToken={resetToken}
              disabled={!boardReady || status !== 'playing' || isComplete}
              referenceVisible={referenceVisible}
              referenceOpacity={referenceOpacity / 100}
              onGenerated={handleGenerated}
              onReadyChange={handleReadyChange}
              onSound={audio.playSound}
              edgeOnly={edgeOnly}
              hintPieceId={hintPieceId}
              minimapVisible={minimapVisible}
              gatherToken={gatherToken}
            />}
            {fullscreen && <div className="fs-hud">
              <button type="button" className="fs-btn" onClick={exitFullscreen} aria-label="Exit full screen"><Minimize2 size={18} /></button>
              <div className="fs-pill"><strong>{progress}%</strong><span>{formatElapsedTime(elapsed)}</span></div>
              {roomControl.connected === false && <span className="fs-status-indicator" role="status" aria-live="polite">Reconnecting...</span>}
              {roomControl.pieceWriteError && <span className="fs-status-indicator is-error" role="alert">{roomControl.pieceWriteError}</span>}
              <button type="button" className={`fs-btn ${referenceVisible ? 'is-on' : ''}`} onClick={() => setReferenceVisible((v) => !v)} aria-label="Toggle reference image"><Image size={18} /></button>
              <button type="button" className={`fs-btn ${referenceWindowOpen ? 'is-on' : ''}`} onClick={toggleReferenceWindow} aria-label="Toggle draggable reference picture" aria-pressed={referenceWindowOpen}><Move size={18} /></button>
              <button type="button" className="fs-btn" onClick={onShare} aria-label="Share room invite"><Share2 size={18} /></button>
              <button type="button" className={`fs-btn fs-chat ${chatOpen ? 'is-on' : ''}`} onClick={() => setChatOpen((o) => !o)} aria-label="Toggle chat"><MessageCircle size={18} /></button>
              {host && status !== 'completed' && <button type="button" className="fs-btn" onClick={togglePause} disabled={!boardReady} aria-label={status === 'paused' ? 'Resume' : 'Pause'}>{status === 'paused' ? <Play size={18} /> : <Pause size={18} />}</button>}
            </div>}
            {status === 'paused' && <div className="board-paused-overlay"><div className="pause-mark"><Pause size={21} /></div><strong>Just a little pause</strong><span>{host ? 'Resume when you are ready.' : 'The host will be right back.'}</span>{host && <button type="button" className="button button-primary" onClick={togglePause}><Play size={15} fill="currentColor" /> Keep going</button>}</div>}
            {referenceWindowOpen && <section id="floating-reference-image" className="floating-reference" ref={referenceWindowRef} style={{ left: `${referencePosition.x}px`, top: `${referencePosition.y}px`, width: `${referenceSize.width}px`, height: `${referenceSize.height}px` }} aria-labelledby="floating-reference-title">
              <header className="floating-reference-header">
                <div className="reference-drag-handle" role="group" tabIndex={0} aria-label="Move reference picture with pointer or arrow keys" onPointerDown={startReferenceDrag} onPointerMove={moveReferenceDrag} onPointerUp={stopReferenceDrag} onPointerCancel={stopReferenceDrag} onKeyDown={moveReferenceByKeyboard}>
                  <Move size={15} aria-hidden="true" /><strong id="floating-reference-title">Reference picture</strong><span>Drag to move</span>
                </div>
                <button type="button" className="floating-reference-close" aria-label="Close reference picture" onClick={() => setReferenceWindowOpen(false)}><X size={17} /></button>
              </header>
              <div className="floating-reference-image" style={{ position: 'relative', containerType: 'size' }}><img src={level?.imageURL || IMAGE_ERROR_PLACEHOLDER} alt={level?.imageAlt || `${level?.title || 'Puzzle'} reference`} draggable="false" onError={setImageFallback} style={referenceImageStyle} /><button type="button" className="floating-reference-resize" aria-label="Resize reference picture with drag or arrow keys" title="Drag to resize; use arrow keys when focused" onPointerDown={startReferenceResize} onPointerMove={moveReferenceResize} onPointerUp={stopReferenceResize} onPointerCancel={stopReferenceResize} onKeyDown={resizeReferenceByKeyboard} /></div>
            </section>}
          </div>
          <div className="board-hint-row"><span><span className="hint-dot" /> Tap a piece to pick it up, tap again to drop it{level?.allowRotation ? ', double-tap to rotate' : ''}</span><span>Zoom, pan, and find your way around</span><button type="button" onClick={() => setReferenceVisible((value) => !value)}>{referenceVisible ? 'Hide reference image' : 'Show reference image'}</button></div>
          {roomControl.pieceWriteError && <p className="form-error game-error" role="alert">{roomControl.pieceWriteError}</p>}
          {completionError && !isComplete && <p className="form-error game-error" role="alert">{completionError}</p>}
        </section>

        <aside className="game-side-panel">
          <div className="table-friends"><div className="side-section-heading"><div><p className="section-eyebrow">AT THE TABLE</p><h2>Good company</h2></div><span className="table-online"><i /> {room.players.length} here</span></div><div className="game-member-list">{room.players.map((player) => <div className="game-member-row" key={player.uid}><Avatar player={player} size="sm" isHost={room.meta.hostId === player.uid} /><span><strong>{player.displayName || 'Puzzle Pal'}</strong><small>{player.uid === user?.uid ? 'You are here' : room.meta.hostId === player.uid ? 'Keeping the room' : 'Finding a fit'}</small></span><i className="member-online-dot" /></div>)}</div></div>
          <div className="recent-activity"><div className="side-section-heading"><div><p className="section-eyebrow">LITTLE WINS</p><h2>Just placed</h2></div><Sparkles size={16} /></div>{activitiesWithNames.length ? <ul>{activitiesWithNames.slice(0, 4).map((activity) => <li key={`${activity.id}-${activity.at}`}><span className="activity-piece"><Check size={12} /></span><span><strong>{activity.player?.displayName || 'A puzzle pal'}</strong><small>found a place for a piece</small></span><time>{formatElapsedTime(Math.max(0, Math.floor((nowMs - Number(activity.at || nowMs)) / 1000)))}</time></li>)}</ul> : <p className="activity-empty">The first piece is waiting for someone to spot it.</p>}</div>
          <div className={`game-chat-area ${chatOpen ? 'is-open' : ''}`}>
            <div className="game-chat-drawer-heading"><strong>Table chat</strong><button type="button" onClick={() => setChatOpen(false)} aria-label="Close chat"><X size={19} /></button></div>
            <ChatPanel messages={room.chat} onSend={roomControl.message} currentUser={user} compact />
          </div>
        </aside>
      </div>

      {showCompletion && !fullscreen && (
        <div ref={doneScreenRef} className="done-screen" role="dialog" aria-modal="true" aria-labelledby="completion-title" aria-describedby="completion-desc">
          <div className="done-card">
            <button type="button" className="done-close" onClick={onReturnFromGame} aria-label={shared ? 'Return to our table' : 'Return to puzzle shelf'}><X size={18} /></button>

            <div className={'done-photo is-' + completionOrientation}>
              <PuzzleImage key={`${level?.imageURL || ''}:${level?.imageRotation || 0}:${level?.pieceCount || 0}`} level={level} fit="contain" onAspectChange={updateCompletionOrientation} />
              <span className="done-photo-badge"><Check size={16} /> Puzzle complete</span>
            </div>

            <div className="done-content">
              <p className="section-eyebrow">A TABLE FULL OF GOOD WORK</p>
              <h2 id="completion-title">Look what you made <em>together.</em></h2>
              <p id="completion-desc" className="done-description">Every piece found its place. Thanks for taking your time with each other.</p>

              <div className="done-stats">
                <div><Clock3 size={15} /><span><small>Time together</small><strong>{formatElapsedTime(elapsed)}</strong></span></div>
                <div><UsersRound size={15} /><span><small>Puzzle pals</small><strong>{contributors.length}</strong></span></div>
                <div><Trophy size={15} /><span><small>Level finished</small><strong>Level {level?.order}</strong></span></div>
              </div>

              <div className="done-contributors">
                <div className="done-contributors-heading"><Sparkles size={15} /><strong>Everybody brought something</strong></div>
                <ul className="done-contributor-list">
                  {contributors.map((player) => (
                    <li key={player.uid}><Avatar player={player} size="sm" /><span>{player.displayName}</span><strong>{player.piecesPlaced.toLocaleString()} pieces</strong></li>
                  ))}
                </ul>
              </div>

              {earnedAchievements.length > 0 && (
                <div className="done-achievement"><Trophy size={16} /><span><small>Achievement earned</small><strong>{earnedAchievements.map((id) => ACHIEVEMENT_NAMES[id] || id).join(' · ')}</strong></span></div>
              )}

              {savingCompletion && <p className="completion-saving" role="status">Saving this little win…</p>}
              {completionError && (
                <div>
                  <p className="form-error" role="alert">{completionError}</p>
                  <button type="button" className="text-action" disabled={savingCompletion} onClick={() => { completionHandled.current = ''; setCompletionAttempt((v) => v + 1) }}>Try saving again</button>
                </div>
              )}

              <div className="done-actions">
                <button type="button" className="button button-primary" onClick={onNextLevel} disabled={!host || !onNextLevel}><Sparkles size={16} /> Next level</button>
                <div className="done-actions-row">
                  <button type="button" className="button button-outline" onClick={restartPuzzle} disabled={!host} title={host ? undefined : 'Only the host can restart'}><RotateCw size={16} /> Play again</button>
                  <button type="button" className="button button-outline" onClick={onReturnFromGame}>{shared ? 'Back to our table' : 'Back to puzzle shelf'}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {showOnboarding && !isComplete && (
        <BoardOnboarding level={level} onClose={() => { setShowOnboarding(false); trackEvent('onboarding_dismissed') }} />
      )}
      <Modal open={confirmExit} onClose={() => setConfirmExit(false)} title="Step away from the table?" description="Your puzzle will stay here for everyone else." className="confirm-modal">
        <div className="confirm-actions"><button type="button" className="button button-quiet" onClick={() => setConfirmExit(false)}>Stay here</button><button type="button" className="button button-primary" onClick={onLeave}><ArrowLeft size={16} /> Leave room</button></div>
      </Modal>
      <Modal open={confirmRestart} onClose={() => setConfirmRestart(false)} title="Start this puzzle over?" description="The board will clear for everyone in the room." className="confirm-modal">
        <div className="confirm-actions"><button type="button" className="button button-quiet" onClick={() => setConfirmRestart(false)}>Keep the finished puzzle</button><button type="button" className="button button-primary" onClick={restartPuzzle}><RotateCw size={16} /> Start over</button></div>
      </Modal>
    </main>
  )
}

function PuzzleGlyph() {
  return <span className="pieces-glyph" aria-hidden="true"><span /><span /><span /><span /></span>
}
