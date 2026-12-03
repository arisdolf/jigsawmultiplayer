import { useCallback, useEffect, useEffectEvent } from 'react'
import { generatePuzzlePieces } from '../utils/puzzleEngine'
import { SpatialIndex } from '../utils/spatialIndex'
import { fitCanvasScale, getCanvasMemoryBudget } from '../utils/canvasMemoryBudget'
import { IS_TOUCH, makeBoardImage, normalizeImageRotation, NEIGHBORS } from './PuzzleBoardRenderer.jsx'

export function usePuzzleBoardSync(runtime, renderer) {
  const {
    level, roomControl, user, isHost, resetToken, onGenerated, onReadyChange,
    workerRef, gridRef, boardImageRef, piecesRef, pendingGroupReleasesRef,
    groupsRef, indexRef, fittedRef, seedRef, seededRef, dragRef, pieceRemovalTimerRef,
    spritesRef, spriteInfoRef, placedLayerRef, flashingRef, pathCacheRef,
    sceneRef, canvasBudgetRef,
    generation, setGeneration, gatherToken,
  } = runtime
  const { buildSprite, rebuildPlacedLayer, markDirty, drawRef, syncPlaced, flash, isLive } = renderer
  const { prepare, piecesRef: roomPiecesRef, subscribePieces, moveMany } = roomControl
  const userId = user?.uid

  const rebuildGroups = useCallback(() => {
    const groups = new Map()
    piecesRef.current.forEach((piece) => {
      const key = piece.group || piece.id
      if (!groups.has(key)) groups.set(key, new Set())
      groups.get(key).add(piece.id)
    })
    groupsRef.current = groups
  }, [groupsRef, piecesRef])

  const applyGroupOffset = useCallback((groupId) => {
    const leader = piecesRef.current.get(groupId)
    const ids = groupsRef.current.get(groupId)
    if (!leader || !ids) return
    const offsetX = Number(leader.groupOffsetX) || 0
    const offsetY = Number(leader.groupOffsetY) || 0
    ids.forEach((id) => {
      const piece = piecesRef.current.get(id)
      if (!piece) return
      piece.baseX = Number.isFinite(piece.baseX) ? piece.baseX : piece.x
      piece.baseY = Number.isFinite(piece.baseY) ? piece.baseY : piece.y
      piece.x = piece.baseX + offsetX
      piece.y = piece.baseY + offsetY
      indexRef.current?.update(piece)
    })
  }, [groupsRef, indexRef, piecesRef])

  const applyAllGroupOffsets = useCallback(() => {
    groupsRef.current.forEach((_ids, groupId) => applyGroupOffset(groupId))
  }, [applyGroupOffset, groupsRef])

  useEffect(() => {
    let cancelled = false
    const image = new Image()
    image.onload = async () => {
      if (cancelled) return
      const canvasBudget = getCanvasMemoryBudget({ sourcePixels: image.naturalWidth * image.naturalHeight })
      canvasBudgetRef.current = canvasBudget
      if (canvasBudget.sourceExceedsBudget) {
        setGeneration({ progress: 0, ready: false, error: 'This image is too large for this device.' })
        onReadyChange(false)
        return
      }
      const imageRotation = normalizeImageRotation(level.imageRotation)
      const imageAspect = level.boardShape === 'circle' ? 1 : imageRotation % 180
        ? image.naturalHeight / image.naturalWidth
        : image.naturalWidth / image.naturalHeight
      setGeneration({ progress: 0, ready: false, error: '' })
      onReadyChange(false)
      try {
        let generated
        if (typeof Worker === 'function') {
          generated = await new Promise((resolve, reject) => {
            const worker = new Worker(new URL('../workers/puzzleWorker.js', import.meta.url), { type: 'module' })
            workerRef.current = worker
            worker.onmessage = ({ data }) => {
              if (data.type === 'progress') {
                if (!cancelled) setGeneration((current) => ({ ...current, progress: data.progress }))
              } else if (data.type === 'ready') {
                worker.terminate()
                if (workerRef.current === worker) workerRef.current = null
                resolve(data)
              } else if (data.type === 'error') {
                worker.terminate()
                if (workerRef.current === worker) workerRef.current = null
                reject(new Error(data.message))
              }
            }
            worker.onerror = (error) => {
              worker.terminate()
              if (workerRef.current === worker) workerRef.current = null
              reject(error)
            }
            worker.postMessage({ pieceCount: level.pieceCount, imageAspect, seed: level.id, layoutSeed: level.layoutSeed, shuffleRotation: Boolean(level.allowRotation), tabDepth: level.boardShape === 'circle' ? Number(level.shapeOptions?.tabDepth) / 9 : 1 })
          })
        } else {
          generated = await generatePuzzlePieces({
            pieceCount: level.pieceCount,
            imageAspect,
            seed: level.id,
            layoutSeed: level.layoutSeed,
            shuffleRotation: Boolean(level.allowRotation),
            tabDepth: level.boardShape === 'circle' ? Number(level.shapeOptions?.tabDepth) / 9 : 1,
            onProgress: (progress) => !cancelled && setGeneration((current) => ({ ...current, progress })),
          })
        }
        const { grid, pieces } = generated
        if (cancelled) return

        const imageCanvas = makeBoardImage(image, grid, imageRotation, canvasBudget)
        const roomPieces = roomPiecesRef.current
        const pieceMap = new Map()
        pieces.forEach((piece) => {
          const remote = roomPieces[piece.id]
          const { pathData, ...pieceData } = piece
          const baseX = Number.isFinite(remote?.x) ? remote.x : piece.x
          const baseY = Number.isFinite(remote?.y) ? remote.y : piece.y
          pieceMap.set(piece.id, {
            ...pieceData,
            ...remote,
            x: baseX,
            y: baseY,
            baseX,
            baseY,
            id: piece.id,
            row: piece.row,
            column: piece.column,
            width: piece.width,
            height: piece.height,
            targetX: piece.targetX,
            targetY: piece.targetY,
            pathData,
            stackOrder: piece.stackOrder ?? piece.row * grid.columns + piece.column,
            group: remote?.group || piece.id,
          })
        })
        fittedRef.current = false
        gridRef.current = grid
        boardImageRef.current = imageCanvas
        piecesRef.current = pieceMap
        rebuildGroups()
        applyAllGroupOffsets()

        // sprites: sized so the biggest stays under ~190px
        const margin = grid.cellSize * 0.42
        const side = grid.cellSize + margin * 2
        const density = imageCanvas.width / grid.width
        const maxSpriteSide = Math.max(1, Math.floor(Math.sqrt(canvasBudget.maxSpritePixels / pieceMap.size)))
        const scale = Math.min(maxSpriteSide / side, 3, density)
        const placedScale = fitCanvasScale(grid.width, grid.height, canvasBudget.maxPlacedPixels * 0.98, canvasBudget.maxPlacedSide)
        const layerScale = Math.min(scale, IS_TOUCH ? 2 : 3, placedScale)
        spriteInfoRef.current = { margin, scale, layerScale }
        spritesRef.current = new Map()
        placedLayerRef.current = null
        flashingRef.current = new Set()
        const all = [...pieceMap.values()]
        for (let i = 0; i < all.length; i += 40) {
          if (cancelled) return
          all.slice(i, i + 40).forEach((piece) => spritesRef.current.set(piece.id, buildSprite(piece, grid, imageCanvas)))
          await new Promise((resolve) => setTimeout(resolve, 0)) // keep the page responsive
        }
        if (cancelled) return
        rebuildPlacedLayer()
        markDirty()
        pathCacheRef.current.clear()
        indexRef.current = new SpatialIndex(grid.cellSize)
        pieceMap.forEach((piece) => indexRef.current.insert(piece))
        onGenerated?.(grid, pieces.length)
        setGeneration({ progress: 1, ready: true, error: '' })
        onReadyChange(true)
        drawRef.current?.()

        seedRef.current = pieces.map((piece) => {
          const seed = { ...piece }
          delete seed.pathData
          return seed
        })
        seededRef.current = false
        if (isHost && resetToken > 0) {
          seededRef.current = true
          await prepare(seedRef.current)
        }
      } catch (error) {
        if (error.name !== 'AbortError' && !cancelled) {
          setGeneration({ progress: 0, ready: false, error: error.message || 'Could not prepare this puzzle.' })
          onReadyChange(false)
        }
      }
    }
    image.onerror = () => !cancelled && setGeneration({ progress: 0, ready: false, error: 'Puzzle image could not load.' })
    image.src = level.imageURL

    return () => {
      cancelled = true
      image.onload = null
      image.onerror = null
      workerRef.current?.terminate()
      workerRef.current = null
    }
  }, [
    level.id, level.layoutSeed, level.imageURL, level.imageRotation, level.pieceCount, level.allowRotation, level.boardShape, level.shapeOptions?.tabDepth,
    resetToken, isHost, prepare, roomPiecesRef, onGenerated, onReadyChange,
    applyAllGroupOffsets, boardImageRef, buildSprite, canvasBudgetRef, drawRef, fittedRef,
    flashingRef, gridRef, indexRef, markDirty, pathCacheRef, piecesRef, placedLayerRef,
    rebuildGroups, rebuildPlacedLayer, seedRef, seededRef, setGeneration, spriteInfoRef,
    spritesRef, workerRef,
  ])

  useEffect(() => {
    if (!generation.ready || !isHost || level.roomStatus !== 'playing') return
    if (!seedRef.current || seededRef.current) return
    const remoteCount = Object.keys(roomPiecesRef.current).length
    if (remoteCount === seedRef.current.length) return // already seeded correctly
    seededRef.current = true
    prepare(seedRef.current).catch((error) => {
      seededRef.current = false
      console.error('Could not seed puzzle pieces', error)
    })
  }, [generation.ready, isHost, level.roomStatus, level.id, prepare, roomPiecesRef, seedRef, seededRef])

  const handlePieceEvent = useEffectEvent((event, currentUserId) => {
    if (event.type === 'reset') {
      window.clearTimeout(pieceRemovalTimerRef.current)
      pieceRemovalTimerRef.current = 0
      if (!gridRef.current || !Object.keys(event.pieces).length) return
      const next = new Map(piecesRef.current)
      Object.entries(event.pieces).forEach(([id, remote]) => {
        const local = next.get(id)
        if (local) {
          const baseX = Number.isFinite(remote.x) ? remote.x : local.baseX ?? local.x
          const baseY = Number.isFinite(remote.y) ? remote.y : local.baseY ?? local.y
          next.set(id, {
            ...local,
            movingBy: null,
            placedBy: null,
            placedByName: null,
            ...remote,
            id,
            baseX,
            baseY,
            x: baseX,
            y: baseY,
            group: remote.group || id,
          })
        }
      })
      piecesRef.current = next
      pendingGroupReleasesRef.current.clear()
      rebuildGroups()
      applyAllGroupOffsets()
      indexRef.current = new SpatialIndex(gridRef.current.cellSize)
      next.forEach((piece) => indexRef.current.insert(piece))
      rebuildPlacedLayer()
      drawRef.current?.()
      return
    }
    if (event.type === 'piece-removed') {
      if (!piecesRef.current.delete(event.id)) return
      window.clearTimeout(pieceRemovalTimerRef.current)
      pieceRemovalTimerRef.current = window.setTimeout(() => {
        pieceRemovalTimerRef.current = 0
        if (!gridRef.current) return
        rebuildGroups()
        indexRef.current = new SpatialIndex(gridRef.current.cellSize)
        piecesRef.current.forEach((piece) => indexRef.current.insert(piece))
        rebuildPlacedLayer()
        markDirty()
        drawRef.current?.()
      }, 40)
      return
    }
    const local = piecesRef.current.get(event.piece.id)
    if (!local) return
    const drag = dragRef.current
    const carried = drag?.kind === 'piece' && drag.members.some((member) => member.piece.id === event.piece.id)
    // our own drag echoing back from Firebase: nothing to do
    if (carried && event.piece.movingBy === currentUserId && !event.piece.placed) {
      drag.groupRevision = Math.max(drag.groupRevision, Number(event.piece.groupRevision) || 0)
      return
    }
    applyRemotePiece(event.piece)
  })

  useEffect(() => subscribePieces((event) => handlePieceEvent(event, userId)), [subscribePieces, userId])

  const gatherLoosePieces = useEffectEvent(() => {
    if (!gridRef.current || !piecesRef.current.size) return
    const grid = gridRef.current
    const now = Date.now()
    const loose = [...piecesRef.current.values()].filter((p) => {
      if (p.placed) return false
      if (p.movingBy && p.movingBy !== userId && Number(p.lockUntil) > now) return false
      const members = groupMembers(p)
      if (members.length > 1) return false // keep joined clusters together
      return true
    })
    if (!loose.length) return
    const spacing = grid.cellSize * 1.35
    const cols = Math.max(2, Math.ceil(Math.sqrt(loose.length)))
    const startX = grid.width + grid.cellSize * 0.8
    const startY = 0
    const updates = []
    loose.forEach((piece, i) => {
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = startX + col * spacing
      const y = startY + row * spacing
      piece.x = x
      piece.y = y
      piece.baseX = x
      piece.baseY = y
      indexRef.current?.update(piece)
      updates.push({ id: piece.id, x, y })
    })
    markDirty()
    drawRef.current?.()
    if (updates.length && moveMany) {
      void moveMany(updates)
    }
  })

  useEffect(() => {
    if (gatherToken) gatherLoosePieces()
  }, [gatherToken])

  function groupMembers(piece) {
    const ids = groupsRef.current.get(piece.group || piece.id)
    if (!ids) return [piece]
    return [...ids].map((id) => piecesRef.current.get(id)).filter(Boolean)
  }

  function flushGroupRelease(groupId) {
    const pending = pendingGroupReleasesRef.current.get(groupId)
    const leader = piecesRef.current.get(groupId)
    if (!pending || !leader || !pending.events.has(groupId) || pending.events.size < pending.expected) return
    pendingGroupReleasesRef.current.delete(groupId)
    const events = [...pending.events.values()].sort((a, b) => (a.id === groupId ? -1 : b.id === groupId ? 1 : 0))
    events.forEach((remote) => applyRemotePiece(remote, { fromCommit: true, deferGroupSync: true }))
    rebuildGroups()
    applyGroupOffset(groupId)
    markDirty()
    drawRef.current?.()
  }

  function applyRemotePiece(remote, { fromCommit = false, deferGroupSync = false } = {}) {
    const local = piecesRef.current.get(remote.id)
    if (!local) return
    const before = local.group || local.id
    const after = remote.group || remote.id
    const leader = piecesRef.current.get(after)
    const remoteRevision = Number(remote.groupRevision) || 0
    const leaderRevision = Number(leader?.groupRevision) || 0
    const commitRevision = Number(remote.groupCommitRevision) || 0
    const leaderCommitRevision = Number(leader?.groupCommitRevision) || 0
    if (!fromCommit && commitRevision === remoteRevision && commitRevision > leaderCommitRevision) {
      let pending = pendingGroupReleasesRef.current.get(after)
      if (!pending || pending.revision !== commitRevision) {
        pending = {
          revision: commitRevision,
          expected: Number(remote.groupSize) || Number(leader?.groupSize) || groupsRef.current.get(after)?.size || 1,
          events: new Map(),
        }
        pendingGroupReleasesRef.current.set(after, pending)
      }
      pending.events.set(remote.id, remote)
      flushGroupRelease(after)
      return
    }
    if (remote.id !== after && remoteRevision < leaderRevision) return

    const wasPlaced = local.placed
    const baseX = Number.isFinite(remote.x) ? remote.x : local.baseX ?? local.x
    const baseY = Number.isFinite(remote.y) ? remote.y : local.baseY ?? local.y
    Object.assign(local, { movingBy: null, placedBy: null, placedByName: null }, remote, {
      baseX,
      baseY,
      x: baseX,
      y: baseY,
      group: after,
    })
    if (before !== after) regroup(local, after)
    if (!wasPlaced && local.placed) flash(local)
    syncPlaced(local)
    if (!deferGroupSync) {
      if (before !== after) applyGroupOffset(before)
      applyGroupOffset(after)
    }
    indexRef.current?.update(local)
    if (!deferGroupSync) {
      if (remote.id === after) flushGroupRelease(after)
      if (!(sceneRef.current.excluded.has(local.id) && isLive(local))) markDirty()
      drawRef.current?.()
    }
  }

  function regroup(piece, key) {
    const old = piece.group || piece.id
    if (old !== key) {
      const groups = groupsRef.current
      const oldSet = groups.get(old)
      oldSet?.delete(piece.id)
      if (oldSet && !oldSet.size) groups.delete(old)
      if (!groups.has(key)) groups.set(key, new Set())
      groups.get(key).add(piece.id)
    }
    piece.group = key
  }

  // Joins the dropped cluster to any true neighbours that line up with it.
  // Returns the merged cluster, or null if nothing joined.
  function connectGroup(members, preferredLeaderId) {
    const tolerance = gridRef.current.cellSize * 0.14
    const pieces = piecesRef.current
    const joined = new Map(members.map((member) => [member.id, member]))
    const now = Date.now()
    let merged = false

    const findJoin = () => {
      for (const piece of joined.values()) {
        for (const [dr, dc] of NEIGHBORS) {
          const neighbor = pieces.get(`${piece.row + dr}-${piece.column + dc}`)
          if (!neighbor || neighbor.placed || joined.has(neighbor.id)) continue
          const dx = piece.x + (neighbor.targetX - piece.targetX) - neighbor.x
          const dy = piece.y + (neighbor.targetY - piece.targetY) - neighbor.y
          if (Math.hypot(dx, dy) > tolerance) continue
          const others = groupMembers(neighbor)
          const blocked = others.some((member) => member.placed
            || (member.rotation || 0) % 360 !== 0
            || (Number(member.groupOffsetX) || 0) !== 0
            || (Number(member.groupOffsetY) || 0) !== 0
            || (member.movingBy && member.movingBy !== user.uid && Number(member.lockUntil) > now))
          if (blocked) continue
          return { others, dx, dy }
        }
      }
      return null
    }

    for (let join = findJoin(); join; join = findJoin()) {
      join.others.forEach((member) => {
        member.x += join.dx
        member.y += join.dy
        joined.set(member.id, member)
      })
      merged = true
    }
    if (!merged) return null

    const all = [...joined.values()]
    const key = preferredLeaderId || all.reduce((a, b) => (a.id < b.id ? a : b)).id
    all.forEach((member) => {
      regroup(member, key)
      member.stackOrder = now
      flash(member, now)
    })
    return all
  }


  return { rebuildGroups, groupMembers, applyGroupOffset, applyAllGroupOffsets, applyRemotePiece, connectGroup }
}
