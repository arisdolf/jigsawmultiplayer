/* eslint-disable react-refresh/only-export-components -- intentional: hook + shared canvas constants in one module */
import { useCallback, useEffect, useEffectEvent } from 'react'
import { getPiecePath, isEdgePiece } from '../utils/puzzleEngine'
import { fitCanvasScale, getCanvasMemoryBudget } from '../utils/canvasMemoryBudget'
import { normalizeRotation as normalizeImageRotation } from '../utils/puzzlePresentation'

export const ZOOM_MIN = 0.02
export const ZOOM_MAX = 2.5
const PATH_CACHE_LIMIT = 600
export const NEIGHBORS = [[-1, 0], [1, 0], [0, -1], [0, 1]]
export const TAP_SLOP = 6
export const FADE_MS = 1800 // outlines fade from the centre out to the edges
export const ZOOM_MS = 1700 // board zooms in to fill the view
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const LIFT_MS = 40  // pick-up lift
const POP_MS = 150    // connect / correct pop
const SETTLE_MS = 80 // drop settle
const easeOutBack = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2)
export const IS_TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
export const CANVAS_BUDGET = getCanvasMemoryBudget()

const SKEL = { rows: 6, columns: 4, cell: 60 }
const SKEL_GRID = { rows: SKEL.rows, columns: SKEL.columns, count: SKEL.rows * SKEL.columns, cellSize: SKEL.cell, seed: 'skeleton' }
const SKEL_PIECES = Array.from({ length: SKEL_GRID.count }, (_, i) => {
  const row = Math.floor(i / SKEL.columns)
  const column = i % SKEL.columns
  return { id: i, row, column, d: getPiecePath({ row, column, width: SKEL.cell, height: SKEL.cell }, SKEL_GRID) }
})

export function JigsawSkeleton() {
  const pad = SKEL.cell * 0.4
  return (
    <svg className="board-loading-jigsaw" viewBox={`${-pad} ${-pad} ${SKEL.columns * SKEL.cell + pad * 2} ${SKEL.rows * SKEL.cell + pad * 2}`} aria-hidden="true">
      {SKEL_PIECES.map((p) => (
        <path
          key={p.id}
          d={p.d}
          transform={`translate(${p.column * SKEL.cell} ${p.row * SKEL.cell})`}
          className="jigsaw-skel-piece"
          style={{ animationDelay: `${(p.row + p.column) * 0.12}s` }}
        />
      ))}
    </svg>
  )
}

export const PALETTE = {
  light: { table: '#f3eee5', board: '#fafcff', shadow: 'rgba(41, 76, 112, 0.14)', rim: '36, 50, 68' },
  dark: { table: '#243244', board: '#34475f', shadow: 'rgba(0, 0, 0, 0.35)', rim: '255, 255, 255' },
}
export const readTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

// lower pixel ratio on phones = far fewer pixels to paint every frame
export function getDpr(count = 0, width = 0, height = 0, budget = CANVAS_BUDGET) {
  let dpr = Math.min(window.devicePixelRatio || 1, budget.maxCanvasDpr, IS_TOUCH ? 1.5 : 2)
  if (count > 300) dpr *= 0.75
  if (width > 0 && height > 0) {
    const maxVisibleDpr = Math.sqrt((budget.maxVisiblePixels * 0.98) / (width * height))
    dpr = Math.min(dpr, maxVisibleDpr)
  }
  return Math.max(0.1, dpr)
}

export { normalizeImageRotation }

export function makeBoardImage(source, grid, rotation = 0, budget = CANVAS_BUDGET) {

  const quarterTurn = rotation % 180 !== 0
  const orientedWidth = quarterTurn ? source.naturalHeight : source.naturalWidth
  const orientedHeight = quarterTurn ? source.naturalWidth : source.naturalHeight
  const ratio = Math.max(grid.width / orientedWidth, grid.height / orientedHeight)
  // keep the photo's real detail (up to a safe canvas size) instead of the small grid size
  const quality = clamp(Math.min(1 / ratio, budget.maxBoardSide / Math.max(grid.width, grid.height)), 1, 4)
  const safeScale = fitCanvasScale(grid.width * quality, grid.height * quality, budget.maxBoardPixels * 0.98, budget.maxBoardSide)
  const safeQuality = quality * safeScale
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(grid.width * safeQuality))
  canvas.height = Math.max(1, Math.round(grid.height * safeQuality))
  const context = canvas.getContext('2d', { alpha: false })
  context.imageSmoothingQuality = 'high'
  const width = source.naturalWidth * ratio * safeQuality
  const height = source.naturalHeight * ratio * safeQuality
  context.save()
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((rotation * Math.PI) / 180)
  context.drawImage(source, -width / 2, -height / 2, width, height)
  context.restore()
  return canvas
}

export function screenToWorld(point, view) {
  return { x: (point.x - view.panX) / view.scale, y: (point.y - view.panY) / view.scale }
}

export function usePuzzleBoardRenderer(runtime) {
  const {
    paletteRef, canvasBudgetRef, canvasRef, dprRef, containerRef, gridRef,
    boardImageRef, settlingRef, piecesRef, pathCacheRef, indexRef, fittedRef,
    landscapeRef, viewRef, dragRef, celebrationRef, spritesRef, sceneRef,
    spriteInfoRef, placedLayerRef, paintedRef, flashingRef, renderRef, frameRef,
    fitZoomRef, rafRef, selectedPieceRef, pieceRemovalTimerRef, drawRef, minimapRef,
    level, user, players, referenceVisible, referenceOpacity, celebrate,
    generation, setRising, setZoom, onCelebrationEnd, fullscreen, edgeOnly, hintPieceId, minimapVisible,
  } = runtime

  const markDirty = useCallback(() => { sceneRef.current.dirty = true }, [sceneRef])
  const finishCelebration = useEffectEvent(() => onCelebrationEnd?.())

  useEffect(() => {
    if (!celebrate || !generation.ready) { setRising(false); return undefined }
    const canvas = canvasRef.current
    const grid = gridRef.current
    if (!canvas || !grid) return undefined
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const scale = Math.min((width - 40) / grid.width, (height - 40) / grid.height)
    celebrationRef.current = {
      start: Date.now(),
      from: { ...viewRef.current },
      to: { scale, panX: (width - grid.width * scale) / 2, panY: (height - grid.height * scale) / 2 },
    }
    setRising(false)
    drawRef.current?.()
    const rise = window.setTimeout(() => setRising(true), FADE_MS + ZOOM_MS + 150)
    const done = window.setTimeout(() => {
      setZoom(viewRef.current.scale)
      finishCelebration()
    }, FADE_MS + ZOOM_MS + 600)
    return () => {
      window.clearTimeout(rise)
      window.clearTimeout(done)
      celebrationRef.current = null
    }
  }, [celebrate, generation.ready, canvasRef, celebrationRef, drawRef, gridRef, setRising, setZoom, viewRef])


  useEffect(() => {
    const apply = () => {
      paletteRef.current = PALETTE[readTheme()]
      markDirty() // the cached scene bakes in the colors, so rebuild it
      drawRef.current?.()
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [drawRef, markDirty, paletteRef])

  const fitView = useCallback((width, height) => {
    const grid = gridRef.current
    if (!grid) return
    const bounds = grid.bounds || { x: 0, y: 0, width: grid.width, height: grid.height }
    const scale = clamp(Math.min((width - 24) / bounds.width, (height - 24) / bounds.height), ZOOM_MIN, 1.15)
    fitZoomRef.current = scale
    viewRef.current = {
      scale,
      panX: (width - bounds.width * scale) / 2 - bounds.x * scale,
      panY: (height - bounds.height * scale) / 2 - bounds.y * scale,
    }
    setZoom(scale)
  }, [fitZoomRef, gridRef, setZoom, viewRef])

  useEffect(() => () => {
    cancelAnimationFrame(frameRef.current)
    cancelAnimationFrame(rafRef.current)
    window.clearTimeout(pieceRemovalTimerRef.current)
    frameRef.current = 0
    rafRef.current = 0
    pieceRemovalTimerRef.current = 0
  }, [frameRef, pieceRemovalTimerRef, rafRef])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return undefined

    const resize = () => {
      const rect = container.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const dpr = getDpr(gridRef.current?.count || 0, rect.width, rect.height, canvasBudgetRef.current)
      dprRef.current = dpr
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      const landscape = rect.width > rect.height
      if (gridRef.current && (!fittedRef.current || landscapeRef.current !== landscape)) {
        fitView(rect.width, rect.height)
        fittedRef.current = true
      }
      landscapeRef.current = landscape
      drawRef.current?.()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(container)
    resize()
    return () => observer.disconnect()
  }, [generation.ready, canvasBudgetRef, canvasRef, containerRef, dprRef, drawRef, fitView, fittedRef, gridRef, landscapeRef])
  useEffect(() => { markDirty(); drawRef.current?.() }, [referenceVisible, referenceOpacity, edgeOnly, markDirty, drawRef])
  useEffect(() => { drawRef.current?.() }, [minimapVisible, drawRef])
  // entering / leaving full screen: fit the board to the new size
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const container = containerRef.current
      if (!container || !gridRef.current) return
      const rect = container.getBoundingClientRect()
      fitView(rect.width, rect.height)
      fittedRef.current = true
      drawRef.current?.()
    }, 220)
    return () => window.clearTimeout(timer)
  }, [fullscreen, containerRef, drawRef, fitView, fittedRef, gridRef])

  renderRef.current = () => {
    const canvas = canvasRef.current
    const grid = gridRef.current
    const image = boardImageRef.current
    const index = indexRef.current
    if (!canvas || !grid || !index) return

    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = IS_TOUCH ? 'medium' : 'high'
    const dpr = dprRef.current || getDpr(grid.count || 0, canvas.width, canvas.height, canvasBudgetRef.current)
    const width = canvas.width / dpr
    const height = canvas.height / dpr
    const celebration = celebrationRef.current
    let fadeP = 0
    if (celebration) {
      const elapsed = Date.now() - celebration.start
      fadeP = clamp(elapsed / FADE_MS, 0, 1)
      const zoomP = clamp((elapsed - FADE_MS) / ZOOM_MS, 0, 1)
      if (zoomP > 0) {
        const eased = 1 - Math.pow(1 - zoomP, 3)
        const { from, to } = celebration
        viewRef.current = {
          scale: from.scale + (to.scale - from.scale) * eased,
          panX: from.panX + (to.panX - from.panX) * eased,
          panY: from.panY + (to.panY - from.panY) * eased,
        }
      }
    }
    const view = viewRef.current
    const px = 1 / view.scale
    const boardRadius = Math.min(22, grid.cellSize * 0.2)
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    context.clearRect(0, 0, width, height)
    context.fillStyle = paletteRef.current.table
    context.fillRect(0, 0, width, height)
    context.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.panX, dpr * view.panY)

    const scene = sceneRef.current
    const useCache = !celebration && view.scale <= cacheScale(scene.bounds || grid.bounds) * 1.25
    let live
    if (useCache) {
      if (scene.dirty || !scene.canvas) buildScene(grid, image)
      const sb = scene.bounds
      context.drawImage(scene.canvas, sb.x, sb.y, sb.width, sb.height)
      live = [...scene.excluded].map((id) => piecesRef.current.get(id)).filter((piece) => piece && !piece.placed)
    } else {
      scene.dirty = true // cache goes stale while drawing live
      drawBackdrop(context, grid, image, px, !IS_TOUCH)
      const visible = {
        x: (0 - view.panX) / view.scale,
        y: (0 - view.panY) / view.scale,
        width: width / view.scale,
        height: height / view.scale,
      }
      live = index.query(visible, grid.cellSize).filter((piece) => !piece.placed)
    }
    live.sort((a, b) => a.stackOrder - b.stackOrder)

    if (celebration && image) {
      const maxR = Math.hypot(grid.width / 2, grid.height / 2)
      context.save()
      context.beginPath()
      context.roundRect(0, 0, grid.width, grid.height, boardRadius)
      context.clip()
      context.beginPath()
      context.arc(grid.width / 2, grid.height / 2, clamp(fadeP * 1.15, 0, 1.05) * maxR, 0, Math.PI * 2)
      context.clip()
      context.drawImage(image, 0, 0, grid.width, grid.height)
      context.restore()
    }

    const frameNow = Date.now()
    const heldDrag = dragRef.current
    const heldSet = heldDrag?.kind === 'piece' ? new Set(heldDrag.members.map((m) => m.piece)) : null
    let lifting = false
    live.forEach((piece) => {
      if (edgeOnly && !isEdgePiece(piece, grid)) return
      const selected = piece === selectedPieceRef.current
      const active = selected || Boolean(heldSet?.has(piece))
      let scale = 1
      let lift = 1
      if (active) {
        const t = clamp((frameNow - (piece.liftAt || 0)) / LIFT_MS, 0, 1)
        if (t < 1) lifting = true
        scale = 1 + 0.08 * easeOutBack(t)
        lift = 1 - Math.pow(1 - t, 3)
      }
      drawSprite(context, piece, px, active, scale, lift)

      if (piece.movingBy && piece.movingBy !== user?.uid && piece.id === (piece.group || piece.id) && piece.width * view.scale > 46) {
        const playerName = players.find((player) => player.uid === piece.movingBy)?.displayName || 'Puzzle Pal'
        context.save()
        context.setTransform(dpr, 0, 0, dpr, 0, 0)
        context.font = '600 11px "DM Sans", sans-serif'
        const labelWidth = context.measureText(playerName).width + 18
        context.fillStyle = '#294c70'
        context.beginPath()
        context.roundRect(view.panX + piece.x * view.scale, view.panY + piece.y * view.scale - 23, labelWidth, 19, 8)
        context.fill()
        context.fillStyle = '#ffffff'
        context.fillText(playerName, view.panX + piece.x * view.scale + 9, view.panY + piece.y * view.scale - 10)
        context.restore()
      }
    })

    // green "click" glow on pieces that just snapped in or joined
    let animating = false
    const now = Date.now()

    // wrong drop: the piece settles back down onto the table
    settlingRef.current.forEach((piece) => {
      const t = (now - (piece.settleAt || 0)) / SETTLE_MS
      if (t >= 1 || piece.placed || heldSet?.has(piece)) { settlingRef.current.delete(piece); return }
      animating = true
      if (celebration) return
      const k = 1 - t
      drawSprite(context, piece, px, true, 1 + 0.07 * k * k, k)
    })

    flashingRef.current.forEach((piece) => {
      const glow = Math.max(0, 1 - (now - (piece.flashAt || 0)) / 700)
      if (glow <= 0) { flashingRef.current.delete(piece); return }
      animating = true
      if (celebration) return

      // pop: a quick grow-and-settle, bigger when the piece locks into the board
      const popT = (now - (piece.flashAt || 0)) / POP_MS
      if (popT < 1) {
        const pulse = Math.sin(Math.PI * popT)
        drawSprite(context, piece, px, true, 1 + (piece.placed ? 0.12 : 0.06) * pulse, pulse)
        if (piece.placed) {
          // expanding ring
          context.save()
          context.translate(piece.x + piece.width / 2, piece.y + piece.height / 2)
          context.rotate(((piece.rotation || 0) * Math.PI) / 180)
          context.scale(1 + 0.35 * popT, 1 + 0.35 * popT)
          context.translate(-piece.width / 2, -piece.height / 2)
          context.strokeStyle = `rgba(46, 176, 102, ${0.6 * (1 - popT)})`
          context.lineWidth = 3 * px
          context.stroke(piecePath(piece))
          context.restore()
        }
      }

      context.save()
      context.translate(piece.x + piece.width / 2, piece.y + piece.height / 2)
      context.rotate(((piece.rotation || 0) * Math.PI) / 180)
      context.translate(-piece.width / 2, -piece.height / 2)
      context.strokeStyle = `rgba(46, 176, 102, ${0.95 * glow})`
      context.lineWidth = 3.4 * px
      if (!IS_TOUCH) {
        context.shadowColor = `rgba(46, 176, 102, ${0.8 * glow})`
        context.shadowBlur = 14 * px
      }
      context.stroke(piecePath(piece))
      context.restore()
    })

    // hint ring: pulsing amber outline around a random unplaced piece
    if (hintPieceId && !celebration) {
      const hintPiece = piecesRef.current.get(hintPieceId)
      if (hintPiece && !hintPiece.placed) {
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 200)
        context.save()
        context.translate(hintPiece.x + hintPiece.width / 2, hintPiece.y + hintPiece.height / 2)
        context.rotate(((hintPiece.rotation || 0) * Math.PI) / 180)
        context.translate(-hintPiece.width / 2, -hintPiece.height / 2)
        context.strokeStyle = `rgba(245, 166, 35, ${0.5 + 0.5 * pulse})`
        context.lineWidth = 5 * px
        context.shadowColor = `rgba(245, 166, 35, ${0.6 * pulse})`
        context.shadowBlur = 12 * px
        context.stroke(piecePath(hintPiece))
        context.restore()
        animating = true
      }
    }

    if (minimapVisible && minimapRef.current) {
      drawMinimap(minimapRef.current, grid, width, height, view)
    }

    const celebrating = celebration && Date.now() - celebration.start < FADE_MS + ZOOM_MS + 60
    if ((animating || celebrating || lifting) && !rafRef.current) {
      rafRef.current = requestAnimationFrame(() => { rafRef.current = 0; renderRef.current?.() })
    }
  }

  drawRef.current = () => {
    if (frameRef.current) return
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0
      renderRef.current?.()
    })
  }
  // pieces that must be drawn live on top of the cache (held, selected, or moved by someone else)
  function isLive(piece) {
    const drag = dragRef.current
    if (drag?.kind === 'piece' && drag.members.some((m) => m.piece === piece)) return true
    if (piece === selectedPieceRef.current) return true
    return Boolean(piece.movingBy && Number(piece.lockUntil) > Date.now())
  }

  function cacheScale(bounds) {
    const budget = canvasBudgetRef.current
    return fitCanvasScale(bounds.width, bounds.height, budget.maxScenePixels * 0.98, budget.maxSceneSide)
  }

  // the area the cached bitmap must cover: the board plus wherever loose pieces ended up
  function tableBounds(grid) {
    let left = grid.bounds.x
    let top = grid.bounds.y
    let right = grid.bounds.x + grid.bounds.width
    let bottom = grid.bounds.y + grid.bounds.height
    piecesRef.current.forEach((piece) => {
      if (piece.placed) return
      left = Math.min(left, piece.x)
      top = Math.min(top, piece.y)
      right = Math.max(right, piece.x + piece.width)
      bottom = Math.max(bottom, piece.y + piece.height)
    })
    const pad = grid.cellSize * 2
    return { x: left - pad, y: top - pad, width: right - left + pad * 2, height: bottom - top + pad * 2 }
  }

  function drawBackdrop(context, grid, image, px, shadows) {

    const radius = Math.min(22, grid.cellSize * 0.2)
    const circle = level.boardShape === 'circle'
    const targetPath = () => {
      context.beginPath()
      if (circle) context.arc(grid.width / 2, grid.height / 2, Math.min(grid.width, grid.height) / 2, 0, Math.PI * 2)
      else context.roundRect(0, 0, grid.width, grid.height, radius)
    }

    context.save()
    if (shadows) {
      context.shadowColor = paletteRef.current.shadow
      context.shadowBlur = 24
      context.shadowOffsetY = 10
    }
    context.fillStyle = paletteRef.current.board
    targetPath()
    context.fill()
    context.restore()

    if (referenceVisible && image && !celebrationRef.current) {
      context.save()
      context.globalAlpha = referenceOpacity
      targetPath()
      context.clip()
      context.drawImage(image, 0, 0, grid.width, grid.height)
      context.restore()
    }
    if (placedLayerRef.current) {
      context.save()
      if (circle) { targetPath(); context.clip() }
      context.drawImage(placedLayerRef.current, 0, 0, grid.width, grid.height)
      context.restore()
    }
    if (circle) {
      targetPath()
      context.strokeStyle = `rgba(${paletteRef.current.rim}, 0.62)`
      context.lineWidth = 3 * px
      context.stroke()
    }
  }

 function drawSprite(context, piece, px, active = false, scale = 1, lift = 1) {
  const sprite = spritesRef.current.get(piece.id)
  if (!sprite) return
  const { margin } = spriteInfoRef.current
  const size = piece.width + margin * 2
  context.save()
  context.translate(piece.x + piece.width / 2, piece.y + piece.height / 2)
  context.rotate(((piece.rotation || 0) * Math.PI) / 180)
  if (scale !== 1) context.scale(scale, scale)
  if (active) {
    context.shadowColor = `rgba(0, 0, 0, ${0.18 * lift})`
    context.shadowBlur = (IS_TOUCH ? 6 : 12) * lift
    context.shadowOffsetY = 3 * lift
  }
  context.drawImage(sprite, -piece.width / 2 - margin, -piece.height / 2 - margin, size, size)
  context.restore()
}

  function drawMinimap(mini, grid, viewWidth, viewHeight, view) {
    const mw = mini.width
    const mh = mini.height
    const g = mini.getContext('2d')
    const bounds = tableBounds(grid)
    const scale = Math.min((mw - 8) / bounds.width, (mh - 8) / bounds.height)
    const ox = (mw - bounds.width * scale) / 2 - bounds.x * scale
    const oy = (mh - bounds.height * scale) / 2 - bounds.y * scale

    g.clearRect(0, 0, mw, mh)
    g.fillStyle = paletteRef.current.table
    g.fillRect(0, 0, mw, mh)

    // Board area
    g.fillStyle = paletteRef.current.board
    g.fillRect(ox, oy, grid.width * scale, grid.height * scale)
    g.strokeStyle = 'rgba(82, 127, 168, 0.45)'
    g.lineWidth = 1
    g.strokeRect(ox, oy, grid.width * scale, grid.height * scale)

    // Placed and loose pieces
    piecesRef.current.forEach((piece) => {
      if (!piece.placed && edgeOnly && !isEdgePiece(piece, grid)) return
      g.fillStyle = piece.placed ? 'rgba(46, 176, 102, 0.7)' : 'rgba(82, 127, 168, 0.75)'
      const px = ox + piece.x * scale
      const py = oy + piece.y * scale
      const pw = Math.max(2, piece.width * scale)
      const ph = Math.max(2, piece.height * scale)
      g.fillRect(px, py, pw, ph)
    })

    // Viewport rectangle
    const vx = ox + (-view.panX / view.scale) * scale
    const vy = oy + (-view.panY / view.scale) * scale
    const vw = (viewWidth / view.scale) * scale
    const vh = (viewHeight / view.scale) * scale
    g.strokeStyle = '#e06b5c'
    g.lineWidth = 1.5
    g.strokeRect(vx, vy, vw, vh)
  }

  // bakes table + board + placed + every idle loose piece into one bitmap
  function buildScene(grid, image) {
    const scene = sceneRef.current
    const bounds = tableBounds(grid)
    scene.bounds = bounds
    const scale = cacheScale(bounds)
    const w = Math.ceil(bounds.width * scale)
    const h = Math.ceil(bounds.height * scale)
    if (!scene.canvas || scene.canvas.width !== w || scene.canvas.height !== h) {
      scene.canvas = document.createElement('canvas')
      scene.canvas.width = w
      scene.canvas.height = h
    }
    const g = scene.canvas.getContext('2d')
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, w, h)
    g.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale)
    const excluded = new Set()
    const idle = []
    piecesRef.current.forEach((piece) => {
      if (piece.placed) return
      if (edgeOnly && !isEdgePiece(piece, grid)) return
      if (isLive(piece)) excluded.add(piece.id)
      else idle.push(piece)
    })
    drawBackdrop(g, grid, image, 1 / scale, false)
    idle.sort((p, q) => p.stackOrder - q.stackOrder).forEach((piece) => drawSprite(g, piece, 1 / scale))
    scene.excluded = excluded
    scene.dirty = false
  }
  // one pre-rendered bitmap per piece: image clipped to the piece shape + baked outline
  const buildSprite = useCallback((piece, grid, image) => {
    const { margin, scale } = spriteInfoRef.current
    const size = Math.ceil((piece.width + margin * 2) * scale)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const g = canvas.getContext('2d')
    g.scale(scale, scale)
    g.translate(margin, margin)
    const path = new Path2D(piece.pathData || getPiecePath(piece, grid))
    const src = piece.width + margin * 2

    g.save()
    g.clip(path)
    const q = image.width / grid.width
    g.imageSmoothingQuality = 'high'
    g.drawImage(image, (piece.targetX - margin) * q, (piece.targetY - margin) * q, src * q, src * q, -margin, -margin, src, src)
    // soft inner highlight + shade, for the cut-cardboard look
    const w = Math.max(1.2 / scale, grid.cellSize * 0.018)
    g.strokeStyle = 'rgba(255,255,255,0.5)'
    g.lineWidth = w * 2.2
    g.stroke(path)
    g.save(); g.translate(w * 0.9, w * 0.9)
    g.strokeStyle = 'rgba(20,40,70,0.22)'; g.lineWidth = w * 1.6; g.stroke(path)
    g.restore()
    g.restore()

    g.strokeStyle = 'rgba(41,76,112,0.55)'
    g.lineWidth = w
    g.stroke(path)
    return canvas
  }, [spriteInfoRef])

  const paintPlaced = useCallback((piece) => {
    const layer = placedLayerRef.current
    const sprite = spritesRef.current.get(piece.id)
    if (!layer || !sprite) return
    const { margin, layerScale } = spriteInfoRef.current
    const size = (piece.width + margin * 2) * layerScale
    layer.getContext('2d').drawImage(sprite, (piece.targetX - margin) * layerScale, (piece.targetY - margin) * layerScale, size, size)
  }, [placedLayerRef, spriteInfoRef, spritesRef])

  const rebuildPlacedLayer = useCallback(() => {
    const grid = gridRef.current
    if (!grid) return
    const { layerScale } = spriteInfoRef.current
    let layer = placedLayerRef.current
    if (!layer) {
      layer = document.createElement('canvas')
      layer.width = Math.ceil(grid.width * layerScale)
      layer.height = Math.ceil(grid.height * layerScale)
      placedLayerRef.current = layer
    }
    layer.getContext('2d').clearRect(0, 0, layer.width, layer.height)
    paintedRef.current = new Set()
    piecesRef.current.forEach((piece) => {
      if (!piece.placed) return
      paintPlaced(piece)
      paintedRef.current.add(piece.id)
    })
  }, [gridRef, paintPlaced, paintedRef, piecesRef, placedLayerRef, spriteInfoRef])

  // call whenever a piece's `placed` flag may have changed
  function syncPlaced(piece) {
    markDirty()
    const painted = paintedRef.current
    if (piece.placed && !painted.has(piece.id)) { paintPlaced(piece); painted.add(piece.id) }
    else if (!piece.placed && painted.has(piece.id)) rebuildPlacedLayer()
  }

  function flash(piece, now = Date.now()) {
    piece.flashAt = now
    flashingRef.current.add(piece)
  }

  function piecePath(piece) {
    const cache = pathCacheRef.current
    const cached = cache.get(piece.id)
    if (cached) {
      cache.delete(piece.id)
      cache.set(piece.id, cached)
      return cached
    }
    const path = new Path2D(piece.pathData || getPiecePath(piece, gridRef.current))
    cache.set(piece.id, path)
    if (cache.size > PATH_CACHE_LIMIT) cache.delete(cache.keys().next().value)
    return path
  }

  // Hit-testing uses its own untransformed canvas. The visible canvas is zoomed/panned,
  // and isPointInPath applies that transform to the path, which broke picking up pieces.

  return { drawRef, markDirty, fitView, buildSprite, rebuildPlacedLayer, syncPlaced, flash, piecePath, isLive }
}
