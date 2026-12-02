import { useCallback, useEffect } from 'react'
import { isCorrectPlacement, isEdgePiece } from '../utils/puzzleEngine'
import { IS_TOUCH, TAP_SLOP, ZOOM_MAX, ZOOM_MIN, clamp, screenToWorld } from './PuzzleBoardRenderer.jsx'

export function usePuzzleBoardInput(runtime, renderer, sync) {
  const {
    level, roomControl, user, disabled, onSound, generation,
    canvasRef, gridRef, piecesRef, indexRef, dragRef, pointerPointsRef,
    pinchRef, lastTapRef, viewRef, selectedPieceRef, lastWriteRef,
    settlingRef, fitZoomRef, hitContextRef, setZoom, edgeOnly,
  } = runtime
  const { drawRef, markDirty, syncPlaced, flash, fitView } = renderer
  const { groupMembers, connectGroup } = sync
  const { moveGroup } = roomControl

  function pointFromEvent(event) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function hitPiece(point) {
    const grid = gridRef.current
    if (!grid || !indexRef.current) return null
    if (!hitContextRef.current) hitContextRef.current = document.createElement('canvas').getContext('2d')
    const hitContext = hitContextRef.current
    const world = screenToWorld(point, viewRef.current)
    const nearby = indexRef.current
      .query({ x: world.x, y: world.y, width: 1, height: 1 }, grid.cellSize)
      .filter((piece) => !piece.placed)
      .filter((piece) => !edgeOnly || isEdgePiece(piece, grid))
      .sort((a, b) => b.stackOrder - a.stackOrder)

    const exact = nearby.find((piece) => {
      const dx = world.x - piece.x - piece.width / 2
      const dy = world.y - piece.y - piece.height / 2
      const angle = -((piece.rotation || 0) * Math.PI) / 180
      const localX = dx * Math.cos(angle) - dy * Math.sin(angle) + piece.width / 2
      const localY = dx * Math.sin(angle) + dy * Math.cos(angle) + piece.height / 2
      return hitContext.isPointInPath(renderer.piecePath(piece), localX, localY)
    })
    if (exact) return exact

    // forgiving fallback: a tap very close to a piece's middle still grabs it
    let best = null
    let bestDistance = grid.cellSize * 0.45
    nearby.forEach((piece) => {
      const distance = Math.hypot(world.x - piece.x - piece.width / 2, world.y - piece.y - piece.height / 2)
      if (distance < bestDistance) { best = piece; bestDistance = distance }
    })
    return best
  }

  function grabPiece(piece, event, point) {

    const world = screenToWorld(point, viewRef.current)
    const members = groupMembers(piece)
    const leader = members.find((member) => member.id === (piece.group || piece.id))
      || members.reduce((a, b) => (a.id < b.id ? a : b))
    const stamp = Date.now()
    const drag = {
      kind: 'piece',
      piece,
      pointerId: event.pointerId,
      pressing: true,
      tapAt: Date.now(),
      downPoint: point,
      offsetX: world.x - piece.x,
      offsetY: world.y - piece.y,
      members: members.map((member) => ({
        piece: member,
        dx: member.x - piece.x,
        dy: member.y - piece.y,
        originalX: member.x,
        originalY: member.y,
      })),
      groupId: leader.id,
      leaderBaseX: Number.isFinite(leader.baseX) ? leader.baseX : leader.x,
      leaderBaseY: Number.isFinite(leader.baseY) ? leader.baseY : leader.y,
      groupOffsetX: Number(leader.groupOffsetX) || 0,
      groupOffsetY: Number(leader.groupOffsetY) || 0,
      groupRevision: Number(leader.groupRevision) || 0,
      anchor: null,
      locked: false,
      lock: null,
    }
    members.forEach((member) => { member.stackOrder = stamp })
    members.forEach((member) => { member.stackOrder = stamp; member.liftAt = stamp })
    selectedPieceRef.current = piece
    dragRef.current = drag
    markDirty()
    onSound('pickup')
    drawRef.current?.()

    drag.lock = Promise.resolve(roomControl.acquirePiece(leader)).then((ok) => {
      if (!ok) console.warn('Piece lock failed', leader.id, roomControl.piecesRef.current[leader.id], 'status:', level.roomStatus)
      if (ok) { drag.locked = true; return true }
      if (dragRef.current === drag) {
        dragRef.current = null
        selectedPieceRef.current = null
        drag.members.forEach((member) => {
          member.piece.x = member.originalX
          member.piece.y = member.originalY
          indexRef.current?.update(member.piece)
        })
        drawRef.current?.()
      }
      return false
    })
  }

  function moveHeld(drag, x, y) {
    drag.members.forEach((member) => {
      member.piece.x = x + member.dx
      member.piece.y = y + member.dy
      indexRef.current.update(member.piece)
    })
    drawRef.current?.()
    if (!drag.locked) return
    const leader = drag.members.find((member) => member.piece.id === drag.groupId)?.piece
    if (leader) {
      drag.groupOffsetX = leader.x - drag.leaderBaseX
      drag.groupOffsetY = leader.y - drag.leaderBaseY
    }
    const now = Date.now()
    const interval = IS_TOUCH ? 220 : 120
    if (now - lastWriteRef.current.at > interval && !lastWriteRef.current.pending) {
      lastWriteRef.current.at = now
      writeGroupOffset(drag)
      onSound('move')
    }

  }

  const writeGroupOffset = useCallback((drag) => {
    if (!drag.locked || lastWriteRef.current.pending) return lastWriteRef.current.pending
    const revision = Math.max(Date.now(), drag.groupRevision + 1)
    drag.groupRevision = revision
    const leader = piecesRef.current.get(drag.groupId)
    if (leader) Object.assign(leader, {
      groupOffsetX: drag.groupOffsetX,
      groupOffsetY: drag.groupOffsetY,
      groupRevision: revision,
    })
    const pending = moveGroup(
      drag.groupId,
      drag.groupOffsetX,
      drag.groupOffsetY,
      revision,
    ).finally(() => {
      if (lastWriteRef.current.pending === pending) lastWriteRef.current.pending = null
    })
    lastWriteRef.current.pending = pending
    return pending
  }, [lastWriteRef, moveGroup, piecesRef])

  // A second quick tap on a carried piece rotates it instead of dropping it
  function tapWhileCarrying(drag) {
    onSound('rotate')
    if (!level.allowRotation || Date.now() - drag.tapAt > 400) return false
    drag.tapAt = Date.now()
    if (drag.members.length > 1) return true // joined pieces can't rotate, but the tap is still used up
    const piece = drag.piece
    piece.rotation = ((piece.rotation || 0) + 90) % 360
    indexRef.current.update(piece)
    drawRef.current?.()
    onSound('pickup')
    if (drag.locked) {
      roomControl.moveMany([{ id: piece.id, rotation: piece.rotation }])
    }
    return true
  }

  async function dropPiece() {
    const drag = dragRef.current
    if (!drag || drag.kind !== 'piece') return
    const piece = drag.piece
    markDirty()
    const members = drag.members.map((member) => member.piece)
    dragRef.current = null
    selectedPieceRef.current = null
    const grid = gridRef.current
    const upright = members.every((member) => (member.rotation || 0) % 360 === 0)
    const correct = upright && isCorrectPlacement(piece, piece.x, piece.y)
    let affected = members

    if (correct) {
      const now = Date.now()
      members.forEach((member) => {
        member.x = member.targetX
        member.y = member.targetY
        member.placed = true
        member.placedBy = user.uid
        flash(member, now)
      })
      onSound('correct')
    }
    members.forEach((member) => indexRef.current.update(member))
    members.forEach(syncPlaced)
    if (!correct) {
      const settleStamp = Date.now()
      members.forEach((member) => { member.settleAt = settleStamp; settlingRef.current.add(member) })
    }
    drawRef.current?.()

    const locked = await drag.lock
    if (!locked) {
      drag.members.forEach((member) => {
        member.piece.placed = false
        member.piece.x = member.originalX
        member.piece.y = member.originalY
        indexRef.current.update(member.piece)
      })
      drag.members.forEach((member) => syncPlaced(member.piece))
      drawRef.current?.()
      return
    }

    if (!correct) {
      const joined = upright ? connectGroup(members, drag.groupId) : null
      if (joined) {
        markDirty()
        affected = joined
        onSound('connect')

      } else if (piece.x >= 0 && piece.y >= 0 && piece.x <= grid.width && piece.y <= grid.height) {
        onSound('incorrect')
      } else {
        onSound('drop')      // dropped out on the table
      }
      affected.forEach((member) => indexRef.current.update(member))
      drawRef.current?.()
    }

    const queued = lastWriteRef.current.pending
    if (queued) await queued
    const groupRevision = Math.max(Date.now(), drag.groupRevision + 1)
    await roomControl.releaseMany(affected.map((member) => ({
      id: member.id,
      x: member.x,
      y: member.y,
      placed: member.placed,
      rotation: member.rotation || 0,
      group: member.group || member.id,
      groupRevision,
    })))
    drawRef.current?.()
  }

  function handlePointerDown(event) {
    if (!generation.ready || disabled) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const point = pointFromEvent(event)
    const pointers = pointerPointsRef.current
    if (event.pointerType === 'touch') pointers.set(event.pointerId, point)

    // Already carrying a piece: click drops it; on touch, drag anywhere moves it and a tap drops it
    const held = dragRef.current
    if (held?.kind === 'piece') {
      event.preventDefault()
      if (event.pointerType === 'touch') {
        if (!held.anchor && !held.pressing) {
          const world = screenToWorld(point, viewRef.current)
          held.anchor = { pointerId: event.pointerId, worldX: world.x, worldY: world.y, pieceX: held.piece.x, pieceY: held.piece.y, moved: false }
        }
      } else if (event.button === 0) {
        if (!tapWhileCarrying(held)) void dropPiece()

      }
      return
    }

    if (event.pointerType === 'touch' && pointers.size >= 2) {
      if (dragRef.current?.kind === 'pan') {
        const pair = [...pointers.entries()].slice(-2)
        const first = pair[0][1]
        const second = pair[1][1]
        const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
        pinchRef.current = {
          pointerIds: pair.map(([id]) => id),
          startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          startScale: viewRef.current.scale,
          worldAnchor: screenToWorld(center, viewRef.current),
        }
        dragRef.current = null
        drawRef.current?.()
      }
      return
    }

    const piece = event.button === 0 ? hitPiece(point) : null

    if (piece) {
      const someoneHasIt = groupMembers(piece).some((member) => member.movingBy && member.movingBy !== user.uid && Number(member.lockUntil) > Date.now())
      if (someoneHasIt) return
      event.preventDefault()
      grabPiece(piece, event, point)
      return
    }

    dragRef.current = { kind: 'pan', pointerId: event.pointerId, startX: point.x, startY: point.y, panX: viewRef.current.panX, panY: viewRef.current.panY, moved: false }
  }

  function handlePointerMove(event) {
    if (disabled) return
    const pointers = pointerPointsRef.current
    if (event.pointerType === 'touch' && pointers.has(event.pointerId)) pointers.set(event.pointerId, pointFromEvent(event))

    const pinch = pinchRef.current
    if (pinch?.pointerIds.includes(event.pointerId)) {
      const first = pointers.get(pinch.pointerIds[0])
      const second = pointers.get(pinch.pointerIds[1])
      if (!first || !second) return
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y))
      const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
      const scale = clamp(pinch.startScale * distance / pinch.startDistance, ZOOM_MIN, ZOOM_MAX)
      viewRef.current.scale = scale
      viewRef.current.panX = center.x - pinch.worldAnchor.x * scale
      viewRef.current.panY = center.y - pinch.worldAnchor.y * scale
      drawRef.current?.()
      event.preventDefault()
      return
    }

    const drag = dragRef.current
    if (drag?.kind === 'piece') {
      const world = screenToWorld(pointFromEvent(event), viewRef.current)
      if (event.pointerType === 'touch') {
        const anchor = drag.anchor
        if (anchor && anchor.pointerId === event.pointerId) {
          if (!anchor.moved && Math.hypot(world.x - anchor.worldX, world.y - anchor.worldY) * viewRef.current.scale <= TAP_SLOP) return
          anchor.moved = true
          moveHeld(drag, anchor.pieceX + world.x - anchor.worldX, anchor.pieceY + world.y - anchor.worldY)
          event.preventDefault()
        } else if (drag.pointerId === event.pointerId && drag.pressing) {
          moveHeld(drag, world.x - drag.offsetX, world.y - drag.offsetY)
          event.preventDefault()
        }
        return
      }
      moveHeld(drag, world.x - drag.offsetX, world.y - drag.offsetY)
      return
    }

    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.kind === 'pan') {
      const point = pointFromEvent(event)
      if (Math.hypot(point.x - drag.startX, point.y - drag.startY) > 3) drag.moved = true
      viewRef.current.panX = drag.panX + point.x - drag.startX
      viewRef.current.panY = drag.panY + point.y - drag.startY
      drawRef.current?.()
    }
  }

  function handlePointerUp(event) {
    const pointers = pointerPointsRef.current
    if (event.pointerType === 'touch') pointers.delete(event.pointerId)
    const pinch = pinchRef.current
    if (pinch?.pointerIds.includes(event.pointerId)) {
      pinchRef.current = null
      setZoom(viewRef.current.scale)
      const remaining = [...pointers.entries()]
      if (remaining.length === 1) {
        const [pointerId, point] = remaining[0]
        dragRef.current = { kind: 'pan', pointerId, startX: point.x, startY: point.y, panX: viewRef.current.panX, panY: viewRef.current.panY, moved: true }
      } else {
        dragRef.current = null
      }
      drawRef.current?.()
      return
    }

    const drag = dragRef.current
    if (drag?.kind === 'piece') {
      const anchor = drag.anchor
      if (anchor && anchor.pointerId === event.pointerId) {
        drag.anchor = null
        if (!anchor.moved) { if (!tapWhileCarrying(drag)) void dropPiece() }
        return
      }
      if (drag.pointerId === event.pointerId && drag.pressing) {
        drag.pressing = false
        const point = pointFromEvent(event)
        // press, drag and release = drop there; a plain tap/click keeps carrying
        if (drag.downPoint && Math.hypot(point.x - drag.downPoint.x, point.y - drag.downPoint.y) > TAP_SLOP) void dropPiece()
      }
      return
    }

    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.kind === 'pan') {
      dragRef.current = null
      drawRef.current?.()
      if (event.pointerType === 'touch' && !drag.moved) {
        const point = pointFromEvent(event)
        const now = Date.now()
        const previous = lastTapRef.current
        if (previous && now - previous.at < 320 && Math.hypot(point.x - previous.x, point.y - previous.y) < 28) {
          const nextScale = viewRef.current.scale > fitZoomRef.current * 1.65
            ? fitZoomRef.current
            : Math.min(ZOOM_MAX, viewRef.current.scale * 1.85)
          lastTapRef.current = null
          changeZoom(nextScale, point)
        } else {
          lastTapRef.current = { ...point, at: now }
        }
      }
    }
  }

  async function rotateSelected() {

    const piece = selectedPieceRef.current
    if (!level.allowRotation || !piece || piece.placed) return
    if (groupMembers(piece).length > 1) return // joined pieces can't be rotated
    piece.rotation = ((piece.rotation || 0) + 90) % 360
    indexRef.current.update(piece)
    drawRef.current?.()
    onSound('rotate')   // replaces onSound('pickup') in tapWhileCarrying; add to rotateSelected
    // a carried piece saves its rotation when it is dropped
    if (dragRef.current?.piece === piece) return
    await roomControl.release(piece.id, { x: piece.x, y: piece.y, placed: false, rotation: piece.rotation })
    drawRef.current?.()
  }

  async function handleKeyboard(event) {
    if (disabled) return
    const piece = selectedPieceRef.current
    if (event.key === ' ' && !piece) {
      event.preventDefault()
      const nextPiece = [...piecesRef.current.values()].find((candidate) => !candidate.placed)
      if (nextPiece && await roomControl.acquirePiece(nextPiece)) {
        selectedPieceRef.current = nextPiece
        markDirty()
        nextPiece.stackOrder = Date.now()
        drawRef.current?.()
      }
      return
    }
    if (event.key.toLowerCase() === 'r' && level.allowRotation && piece) {
      event.preventDefault()
      await rotateSelected()
      return
    }
    if (piece && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault()
      const step = 12 / viewRef.current.scale
      const drag = dragRef.current?.piece === piece ? dragRef.current : null
      let nextX = piece.x
      let nextY = piece.y
      if (event.key === 'ArrowUp') nextY -= step
      if (event.key === 'ArrowDown') nextY += step
      if (event.key === 'ArrowLeft') nextX -= step
      if (event.key === 'ArrowRight') nextX += step
      if (drag) {
        moveHeld(drag, nextX, nextY)
      } else {
        piece.x = nextX
        piece.y = nextY
        indexRef.current.update(piece)
        drawRef.current?.()
        void roomControl.move(piece.id, piece.x, piece.y)
      }
      return
    }
    if (event.key === 'Enter' && piece) {
      event.preventDefault()
      if (dragRef.current?.piece === piece) { await dropPiece(); return }
      const correct = (piece.rotation || 0) % 360 === 0 && isCorrectPlacement(piece, piece.x, piece.y, viewRef.current.scale)
      if (correct) {
        piece.x = piece.targetX
        piece.y = piece.targetY
        piece.placed = true
        syncPlaced(piece)
        piece.placedBy = user.uid
        onSound('correct')
      } else if (piece.x >= 0 && piece.y >= 0 && piece.x <= gridRef.current.width && piece.y <= gridRef.current.height) {
        onSound('incorrect')
      }
      await roomControl.release(piece.id, { x: piece.x, y: piece.y, placed: correct, rotation: piece.rotation || 0 })
      selectedPieceRef.current = null
      markDirty()
      drawRef.current?.()
      return
    }
    if (event.key === 'Escape' && piece) {
      event.preventDefault()
      const drag = dragRef.current?.piece === piece ? dragRef.current : null
      dragRef.current = null
      const held = drag ? drag.members.map((member) => member.piece) : [piece]
      if (lastWriteRef.current.pending) await lastWriteRef.current.pending
      const groupRevision = drag ? Math.max(Date.now(), drag.groupRevision + 1) : Date.now()
      await roomControl.releaseMany(held.map((member) => ({
        id: member.id,
        x: member.x,
        y: member.y,
        placed: false,
        rotation: member.rotation || 0,
        group: member.group || member.id,
        groupRevision,
      })))
      selectedPieceRef.current = null
      markDirty()
      drawRef.current?.()
    }
  }


  function changeZoom(nextZoom, anchor) {
    const canvas = canvasRef.current
    if (!canvas) return
    const view = viewRef.current
    const nextScale = clamp(nextZoom, ZOOM_MIN, ZOOM_MAX)
    const center = anchor || { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 }
    const world = screenToWorld(center, view)
    view.panX = center.x - world.x * nextScale
    view.panY = center.y - world.y * nextScale
    view.scale = nextScale
    setZoom(nextScale)
    drawRef.current?.()
  }

  function resetView() {
    const canvas = canvasRef.current
    if (!canvas) return
    fitView(canvas.clientWidth, canvas.clientHeight)
    drawRef.current?.()
  }

  function handleWheel(event) {
    if (!event.ctrlKey && Math.abs(event.deltaY) < 20) return
    event.preventDefault()
    const factor = event.deltaY < 0 ? 1.1 : 0.91
    changeZoom(viewRef.current.scale * factor, pointFromEvent(event))
  }


  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  })

  useEffect(() => {
    const timer = window.setInterval(() => {
      const drag = dragRef.current
      if (drag?.kind === 'piece' && drag.locked) writeGroupOffset(drag)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [dragRef, writeGroupOffset])

  return { handlePointerDown, handlePointerMove, handlePointerUp, handleKeyboard, handleWheel, rotateSelected, changeZoom, resetView }
}
