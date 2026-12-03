import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Combine, Image, Maximize2, Minimize2, ScanLine, X } from 'lucide-react'
import PuzzleBoard from './PuzzleBoard'
import { reportRaceProgress } from '../../rooms/services/raceService'
import '../styles/components/ModePuzzleBoard.css'

const noop = () => {}

function privateBoard(storageKey) {
  let saved
  try { saved = JSON.parse(localStorage.getItem(storageKey)) } catch { /* New board if storage is unavailable. */ }
  const piecesRef = { current: saved && typeof saved === 'object' ? saved : {} }
  const listeners = new Set()

  function moveMany(updates) {
    for (const update of updates) {
      const piece = { ...piecesRef.current[update.id], ...update }
      piecesRef.current[update.id] = piece
      for (const listener of listeners) listener({ type: 'piece', piece })
    }
    try { localStorage.setItem(storageKey, JSON.stringify(piecesRef.current)) } catch { /* Play can continue in memory. */ }
  }

  return {
    piecesRef,
    subscribePieces(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    acquirePiece: async () => true,
    moveGroup: async () => {}, // The canvas already renders the drag; commit the group when dropped.
    move: (id, x, y) => moveMany([{ id, x, y }]),
    moveMany,
    release: (id, update) => moveMany([{ id, ...update, groupOffsetX: 0, groupOffsetY: 0 }]),
    releaseMany: (updates) => moveMany(updates.map((update) => ({ ...update, groupOffsetX: 0, groupOffsetY: 0 }))),
  }
}

export default function RaceBoard({ code, uid, level, disabled = false, onFinish, onReadyChange, publishProgress = true, referenceVisible: controlledReferenceVisible, allowReferenceToggle = true, chaos = false, onChaos, onSound = noop }) {
  const user = useMemo(() => ({ uid }), [uid])
  const raceLevel = useMemo(() => ({ ...level, roomStatus: 'playing', layoutSeed: code }), [level, code])
  const control = useMemo(() => privateBoard(
    `jigsawmult:race:1:${code}:${uid}:${level.id}:${level.pieceCount}`,
  ), [code, uid, level.id, level.pieceCount])
  const [total, setTotal] = useState(0)
  const countPieces = useCallback((_grid, count) => setTotal(count), [])
  const [placed, setPlaced] = useState(() => Object.values(control.piecesRef.current).filter((piece) => piece.placed).length)
  const shellRef = useRef(null)
  const [localReferenceVisible, setLocalReferenceVisible] = useState(false)
  const referenceVisible = controlledReferenceVisible ?? localReferenceVisible
  const [referenceOpacity, setReferenceOpacity] = useState(18)
  const [pictureOpen, setPictureOpen] = useState(false)
  const [edgeOnly, setEdgeOnly] = useState(false)
  const [minimapVisible, setMinimapVisible] = useState(false)
  const [gatherToken, setGatherToken] = useState(0)
  const [hintPieceId, setHintPieceId] = useState(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    if (!chaos || disabled) return undefined
    let timer
    let countdown
    const schedule = () => {
      timer = setTimeout(() => {
        let left = 3
        onChaos?.(`Loose pieces shuffle in ${left}…`)
        countdown = setInterval(() => {
          left -= 1
          if (left > 0) onChaos?.(`Loose pieces shuffle in ${left}…`)
          else {
            clearInterval(countdown)
            const loose = Object.values(control.piecesRef.current).filter((piece) => !piece.placed)
            control.moveMany(loose.map((piece) => ({
              id: piece.id,
              x: -100 + Math.random() * 500,
              y: -100 + Math.random() * 500,
              rotation: (Number(piece.rotation || 0) + 90) % 360,
              groupOffsetX: 0,
              groupOffsetY: 0,
            })))
            onChaos?.('Loose pieces shuffled and rotated. Placed pieces stayed put.')
            schedule()
          }
        }, 1000)
      }, 22000 + Math.random() * 10000)
    }
    schedule()
    return () => { clearTimeout(timer); clearInterval(countdown) }
  }, [chaos, disabled, control, onChaos])
  useEffect(() => control.subscribePieces(() => {
    setPlaced(Object.values(control.piecesRef.current).filter((piece) => piece.placed).length)
  }), [control])
  useEffect(() => {
    if (publishProgress && total > 0) {
      const placedIds = Object.values(control.piecesRef.current).filter((piece) => piece.placed).map((piece) => piece.id)
      void reportRaceProgress(uid, code, placed, total, placedIds).catch(() => {})
    }
  }, [uid, code, placed, total, control, publishProgress])
  const complete = total > 0 && placed === total
  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) await shellRef.current?.requestFullscreen?.()
    else await document.exitFullscreen?.()
  }
  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === shellRef.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  useEffect(() => {
    if (!hintPieceId) return undefined
    const timer = setTimeout(() => setHintPieceId(null), 3000)
    return () => clearTimeout(timer)
  }, [hintPieceId])
  function hintPiece() {
    const pieces = Object.values(control.piecesRef.current).filter((piece) => !piece.placed)
    if (pieces.length) setHintPieceId(pieces[Math.floor(Math.random() * pieces.length)].id)
  }
  useEffect(() => {
    if (complete) onFinish()
  }, [complete, onFinish])
  return <section className="mode-play-surface" ref={shellRef} aria-label={`${level.title} puzzle game`}>
    <div className="mode-play-status"><strong>{placed.toLocaleString()} <span>of</span> {(total || level.pieceCount).toLocaleString()}</strong><span>pieces placed</span></div>
    <div className="mode-board-toolbar" aria-label="Puzzle tools">
      {allowReferenceToggle && <>
        <button type="button" className={referenceVisible ? 'is-active' : ''} aria-pressed={referenceVisible} onClick={() => setLocalReferenceVisible((value) => !value)}><Image size={16} /> Reference</button>
        <label className="mode-reference-opacity"><span>Reference opacity</span><input aria-label="Reference opacity" type="range" min="5" max="70" value={referenceOpacity} disabled={!referenceVisible} onChange={(event) => setReferenceOpacity(Number(event.target.value))} /></label>
        <button type="button" className={pictureOpen ? 'is-active' : ''} aria-pressed={pictureOpen} onClick={() => setPictureOpen((value) => !value)}><Image size={16} /> Picture</button>
      </>}
      {(total || level.pieceCount) >= 100 && <>
        <button type="button" className={edgeOnly ? 'is-active' : ''} aria-pressed={edgeOnly} onClick={() => setEdgeOnly((value) => !value)}><ScanLine size={16} /> Edges</button>
        <button type="button" className={minimapVisible ? 'is-active' : ''} aria-pressed={minimapVisible} onClick={() => setMinimapVisible((value) => !value)}>Map</button>
        <button type="button" onClick={() => setGatherToken((value) => value + 1)}><Combine size={16} /> Gather</button>
        <button type="button" onClick={hintPiece}>Hint</button>
      </>}
      <button type="button" className="mode-fullscreen-toggle" onClick={() => void toggleFullscreen()}>{fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}<span>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span></button>
    </div>
    <div className="mode-board-frame" inert={disabled || complete}>
      {pictureOpen && <figure className="mode-picture-reference"><button type="button" aria-label="Close reference picture" onClick={() => setPictureOpen(false)}><X size={16} /></button><img src={level.imageURL} alt={level.imageAlt || `${level.title} reference`} /></figure>}
      <PuzzleBoard level={raceLevel} user={user} roomControl={control} isHost={false}
        disabled={disabled || complete} onGenerated={countPieces} onReadyChange={onReadyChange}
        onSound={onSound} referenceVisible={referenceVisible} referenceOpacity={referenceOpacity / 100}
        edgeOnly={edgeOnly} minimapVisible={minimapVisible} gatherToken={gatherToken} hintPieceId={hintPieceId} />
    </div>
  </section>
}
