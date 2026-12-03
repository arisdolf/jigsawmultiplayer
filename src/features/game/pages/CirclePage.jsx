import { useId, useRef, useState } from 'react'
import '../styles/pages/CirclePage.css'

const radius = 180
const point = (r, angle) => [r * Math.cos(angle), r * Math.sin(angle)]
const pieces = [{ path: 'M -36 0 A 36 36 0 1 0 36 0 A 36 36 0 1 0 -36 0 Z', center: [0, 0] }]
for (let ring = 0; ring < 3; ring++) {
  const inner = 36 + ring * 48
  const outer = inner + 48
  for (let sector = 0; sector < 8; sector++) {
    const start = sector * Math.PI / 4
    const end = start + Math.PI / 4
    pieces.push({
      path: `M ${point(inner, start)} L ${point(outer, start)} A ${outer} ${outer} 0 0 1 ${point(outer, end)} L ${point(inner, end)} A ${inner} ${inner} 0 0 0 ${point(inner, start)} Z`,
      center: point((inner + outer) / 2, (start + end) / 2),
    })
  }
}

function initialPieces() {
  return pieces.map((piece, index) => {
    const slot = (index * 7) % pieces.length
    return { x: 80 + (slot % 5) * 160 - 400 - piece.center[0], y: 480 + Math.floor(slot / 5) * 120 - 210 - piece.center[1], placed: false }
  })
}

function CircleBoard({ level }) {
  const clipId = useId().replaceAll(':', '')
  const svgRef = useRef(null)
  const drag = useRef(null)
  const [positions, setPositions] = useState(initialPieces)
  const [selected, setSelected] = useState(null)
  const [reference, setReference] = useState(true)
  const [imageFailed, setImageFailed] = useState(false)
  const complete = positions.filter((piece) => piece.placed).length
  function coordinates(event) {
    const matrix = svgRef.current.getScreenCTM()
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  }
  function move(index, x, y, snap = false) {
    setPositions((current) => current.map((piece, i) => i === index
      ? snap && Math.hypot(x, y) < 24 ? { x: 0, y: 0, placed: true }
        : { x: Math.max(-390 - pieces[i].center[0], Math.min(390 - pieces[i].center[0], x)), y: Math.max(-200 - pieces[i].center[1], Math.min(820 - pieces[i].center[1], y)), placed: false }
      : piece))
  }
  const order = positions.map((_, index) => index).sort((a, b) => Number(a === selected) - Number(b === selected))
  return <>
    <div className="circle-controls">
      <p role="status">{complete === pieces.length ? 'Circle complete!' : `${complete} of ${pieces.length} pieces placed`}</p>
      <label><input type="checkbox" checked={reference} onChange={(event) => setReference(event.target.checked)} /> Show reference</label>
      <button className="text-action" onClick={() => { setPositions(initialPieces()); setSelected(null) }}>Restart</button>
    </div>
    <p className="circle-instructions">Drag each piece into the circle. Keyboard: select a piece, use arrow keys to move, then Enter to place.</p>
    {imageFailed && <p role="alert">This picture could not load. Choose another puzzle.</p>}
    <svg ref={svgRef} className="circle-workspace" viewBox="0 0 800 1050" aria-label={`${level.title}, circular puzzle workspace`}>
      <defs>
        <clipPath id={`${clipId}-outline`}><circle r={radius} /></clipPath>
        {pieces.map((piece, index) => <clipPath key={index} id={`${clipId}-${index}`}><path d={piece.path} /></clipPath>)}
      </defs>
      <g transform="translate(400 210)">
        <circle r={radius} className="circle-target" />
        {reference && <g clipPath={`url(#${clipId}-outline)`} opacity=".18"><image href={level.imageURL} x={-radius} y={-radius} width={radius * 2} height={radius * 2} preserveAspectRatio="xMidYMid slice" transform={`rotate(${level.imageRotation || 0})`} /></g>}
      </g>
      {order.map((index) => {
        const piece = positions[index]
        return <g key={index} transform={`translate(${400 + piece.x} ${210 + piece.y})`} className={`circle-piece ${piece.placed ? 'placed' : ''}`}
          tabIndex={piece.placed ? -1 : 0} role="button" aria-label={`Piece ${index + 1}${piece.placed ? ', placed' : ''}`}
          onPointerDown={(event) => {
            if (piece.placed) return
            const cursor = coordinates(event)
            drag.current = { index, x: cursor.x - piece.x, y: cursor.y - piece.y }
            setSelected(index)
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (drag.current?.index !== index) return
            const cursor = coordinates(event)
            move(index, cursor.x - drag.current.x, cursor.y - drag.current.y)
          }}
          onPointerUp={(event) => {
            if (drag.current?.index !== index) return
            const cursor = coordinates(event)
            move(index, cursor.x - drag.current.x, cursor.y - drag.current.y, true)
            drag.current = null
          }} onPointerCancel={() => { drag.current = null }}
          onKeyDown={(event) => {
            if (piece.placed) return
            const step = event.shiftKey ? 2 : 16
            const directions = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
            if (event.key === 'Enter' || directions[event.key]) {
              event.preventDefault()
              setSelected(index)
              const [dx, dy] = directions[event.key] || [0, 0]
              move(index, piece.x + dx, piece.y + dy, event.key === 'Enter')
            }
          }}>
          <g clipPath={`url(#${clipId}-${index})`}><image href={level.imageURL} x={-radius} y={-radius} width={radius * 2} height={radius * 2} preserveAspectRatio="xMidYMid slice" transform={`rotate(${level.imageRotation || 0})`} onError={() => setImageFailed(true)} /></g>
          <path d={pieces[index].path} className="circle-piece-edge" />
        </g>
      })}
    </svg>
  </>
}

export default function CirclePage({ levels, onBack }) {
  const [selected, setSelected] = useState('')
  const available = levels.filter((level) => level.isActive && !level.isLocked)
  const level = available.find((item) => item.id === selected) || available[0]
  return <main className="page-wrap circle-page">
    <header><button className="text-action" onClick={onBack}>Back to modes</button><h1>Circle Puzzle</h1><p>Complete a round picture with 25 curved pieces.</p></header>
    <label>Picture<select value={level?.id || ''} onChange={(event) => setSelected(event.target.value)}>{available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
    {level ? <CircleBoard key={level.id} level={level} /> : <p role="status">Loading your puzzles…</p>}
  </main>
}
