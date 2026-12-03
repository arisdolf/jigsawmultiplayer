import { useEffect, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { JigsawSkeleton, usePuzzleBoardRenderer, PALETTE, readTheme, CANVAS_BUDGET } from './PuzzleBoardRenderer.jsx'
import { usePuzzleBoardInput } from './PuzzleBoardInput.js'
import { usePuzzleBoardSync } from './PuzzleBoardSync.js'
import '../styles/components/PuzzleBoard.css'

export default function PuzzleBoard({
  level,
  roomControl,
  user,
  isHost,
  players = [],
  resetToken = 0,
  disabled = false,
  referenceVisible,
  referenceOpacity = 0.16,
  onGenerated,
  onReadyChange,
  onSound,
  celebrate = false,
  onCelebrationEnd,
  fullscreen = false,
  edgeOnly = false,
  hintPieceId = null,
  minimapVisible = false,
  gatherToken = 0,
}) {
  const paletteRef = useRef(PALETTE[readTheme()])
  const canvasBudgetRef = useRef(CANVAS_BUDGET)
  const canvasRef = useRef(null)
  const dprRef = useRef(1)
  const containerRef = useRef(null)
  const workerRef = useRef(null)
  const gridRef = useRef(null)
  const boardImageRef = useRef(null)
  const settlingRef = useRef(new Set())
  const piecesRef = useRef(new Map())
  const pendingGroupReleasesRef = useRef(new Map())
  const pathCacheRef = useRef(new Map())
  const groupsRef = useRef(new Map())
  const indexRef = useRef(null)
  const fittedRef = useRef(false)
  const landscapeRef = useRef(null)
  const viewRef = useRef({ scale: 1, panX: 0, panY: 0 })
  const roomStatusRef = useRef(level.roomStatus)
  useEffect(() => { roomStatusRef.current = level.roomStatus }, [level.roomStatus])
  const dragRef = useRef(null)
  const pointerPointsRef = useRef(new Map())
  const pinchRef = useRef(null)
  const seedRef = useRef(null)
  const seededRef = useRef(false)
  const lastTapRef = useRef(null)
  const celebrationRef = useRef(null)
  const spritesRef = useRef(new Map())
  const sceneRef = useRef({ canvas: null, dirty: true, excluded: new Set() })
  const spriteInfoRef = useRef({ margin: 0, scale: 1, layerScale: 1 })
  const placedLayerRef = useRef(null)
  const paintedRef = useRef(new Set())
  const flashingRef = useRef(new Set())
  const renderRef = useRef(null)
  const frameRef = useRef(0)
  const [rising, setRising] = useState(false)
  const fitZoomRef = useRef(1)
  const rafRef = useRef(0)
  const selectedPieceRef = useRef(null)
  const lastWriteRef = useRef({ at: 0, pending: null })
  const pieceRemovalTimerRef = useRef(0)
  const hitContextRef = useRef(null)
  const drawRef = useRef(null)
  const minimapRef = useRef(null)
  const [generation, setGeneration] = useState({ progress: 0, ready: false, error: '' })
  const [zoom, setZoom] = useState(1)

  const runtime = {
    level, roomControl, user, isHost, players, resetToken, disabled, referenceVisible,
    referenceOpacity, onGenerated, onReadyChange, onSound, celebrate, onCelebrationEnd, fullscreen, edgeOnly, hintPieceId, minimapVisible, gatherToken,
    paletteRef, canvasBudgetRef, canvasRef, dprRef, containerRef, workerRef, gridRef,
    boardImageRef, settlingRef, piecesRef, pendingGroupReleasesRef, pathCacheRef, groupsRef,
    indexRef, fittedRef, landscapeRef, viewRef, roomStatusRef, dragRef, pointerPointsRef,
    pinchRef, seedRef, seededRef, lastTapRef, celebrationRef, spritesRef, sceneRef,
    spriteInfoRef, placedLayerRef, paintedRef, flashingRef, renderRef, frameRef, fitZoomRef,
    rafRef, selectedPieceRef, lastWriteRef, pieceRemovalTimerRef, hitContextRef, drawRef, minimapRef,
    generation, setGeneration, rising, setRising, zoom, setZoom,
  }
  const renderer = usePuzzleBoardRenderer(runtime)
  const sync = usePuzzleBoardSync(runtime, renderer)
  const input = usePuzzleBoardInput(runtime, renderer, sync)

  return (
    <div ref={containerRef} className={`puzzle-canvas-shell ${celebrate ? 'is-celebrating' : ''} ${rising ? 'is-rising' : ''}`} aria-label={`${level.title} puzzle workspace`}>
      {!generation.ready && (
        <div className={`board-loading ${generation.error ? 'has-error' : ''}`} role="status" aria-live="polite">
          {!generation.error && <JigsawSkeleton />}
          <div className="board-loading-copy">
            <strong>{generation.error ? 'Puzzle unavailable' : 'Setting the table'}</strong>
            <span>{generation.error || `Preparing ${level.pieceCount.toLocaleString()} pieces · ${Math.round(generation.progress * 100)}%`}</span>
            {!generation.error && <div className="loading-track"><i style={{ width: `${generation.progress * 100}%` }} /></div>}
          </div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className={`puzzle-canvas ${generation.ready ? 'is-ready' : ''}`}
        style={{ touchAction: 'none' }}
        role="application"
        tabIndex={0}
        onContextMenu={(event) => event.preventDefault()}
        aria-label="Jigsaw puzzle board. Click or tap a piece to pick it up, move it, then click or tap again to put it down."
        aria-describedby="puzzle-keyboard-help"
        onPointerDown={input.handlePointerDown}
        onPointerMove={input.handlePointerMove}
        onPointerUp={input.handlePointerUp}
        onPointerCancel={input.handlePointerUp}

        onKeyDown={input.handleKeyboard}
      />
      <p id="puzzle-keyboard-help" className="sr-only">Drag empty board space to move the board. Drag a piece to move it. Press Space to select the next loose piece. Use arrow keys to move it, Enter to place it, and Escape to release it. Press R to rotate a piece when rotation is enabled.</p>
      {minimapVisible && generation.ready && (
        <canvas ref={minimapRef} className="board-minimap" width={150} height={105} aria-label="Puzzle minimap" />
      )}
      <div className="canvas-zoom-controls" aria-label="Puzzle view controls">
        <button type="button" aria-label="Zoom out" onClick={() => input.changeZoom(viewRef.current.scale / 1.18)}>−</button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" onClick={() => input.changeZoom(viewRef.current.scale * 1.18)}>+</button>
        <button type="button" aria-label="Reset view" onClick={input.resetView}>Reset</button>
        {level.allowRotation && <button type="button" aria-label="Rotate selected piece" onClick={input.rotateSelected}><RotateCw size={15} /> Rotate</button>}
      </div>
    </div>
  )
}
