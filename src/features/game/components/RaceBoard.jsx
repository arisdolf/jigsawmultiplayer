import { useCallback, useEffect, useMemo, useState } from 'react'
import PuzzleBoard from './PuzzleBoard'
import { reportRaceProgress } from '../../rooms/services/raceService'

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

export default function RaceBoard({ code, uid, level, disabled = false, onFinish, onReadyChange, publishProgress = true, referenceVisible = true, chaos = false, onChaos }) {
  const user = useMemo(() => ({ uid }), [uid])
  const raceLevel = useMemo(() => ({ ...level, roomStatus: 'playing', layoutSeed: code }), [level, code])
  const control = useMemo(() => privateBoard(
    `jigsawmult:race:1:${code}:${uid}:${level.id}:${level.pieceCount}`,
  ), [code, uid, level.id, level.pieceCount])
  const [total, setTotal] = useState(0)
  const countPieces = useCallback((_grid, count) => setTotal(count), [])
  const [placed, setPlaced] = useState(() => Object.values(control.piecesRef.current).filter((piece) => piece.placed).length)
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
  useEffect(() => {
    if (complete) onFinish()
  }, [complete, onFinish])
  return <>
    <p>{placed} of {total || level.pieceCount} pieces placed</p>
    <div inert={disabled || complete} style={{ height: 'clamp(340px, 65dvh, 800px)' }}>
      <PuzzleBoard level={raceLevel} user={user} roomControl={control} isHost={false}
        disabled={disabled || complete} onGenerated={countPieces} onReadyChange={onReadyChange}
        onSound={noop} referenceVisible={referenceVisible} />
    </div>
  </>
}
