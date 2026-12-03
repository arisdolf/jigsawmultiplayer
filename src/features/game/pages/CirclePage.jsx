import { useState } from 'react'
import { Circle, SlidersHorizontal } from 'lucide-react'
import PuzzlePicker from '../../levels/components/PuzzlePicker'
import CircleShapeEditor from '../components/CircleShapeEditor'
import '../styles/pages/CirclePage.css'

const DEFAULT_SHAPE = { gridSize: 5, tabDepth: 9 }

export default function CirclePage({ levels, onBack, onPlay }) {
  const [selected, setSelected] = useState('')
  const [shapeOptions, setShapeOptions] = useState(DEFAULT_SHAPE)
  const [editingShape, setEditingShape] = useState(false)
  const available = levels.filter((level) => level.isActive && !level.isLocked)
  const level = available.find((item) => item.id === selected) || available[0]
  const pieceCount = shapeOptions.gridSize ** 2
  return <main className="page-wrap circle-page">
    <header><button className="text-action" onClick={onBack}>Back to modes</button><p className="section-eyebrow">A ROUND PUZZLE ON THE REGULAR BOARD</p><h1>Circle Puzzle</h1><p>Use the regular puzzle board, free dragging, and controls with a circular target.</p></header>
    <button type="button" className="text-action circle-shape-toggle" aria-expanded={editingShape} onClick={() => setEditingShape((value) => !value)}><SlidersHorizontal size={16} /> {editingShape ? 'Close piece maker' : 'Open piece maker'}</button>
    {editingShape && <CircleShapeEditor value={shapeOptions} onChange={setShapeOptions} onClose={() => setEditingShape(false)} />}
    {level && <PuzzlePicker levels={available} value={level.id} onChange={setSelected} label="Choose a puzzle" />}
    {level
      ? <button type="button" className="button button-primary circle-start" onClick={() => onPlay(level, pieceCount, shapeOptions)}><Circle size={18} /> Start circle puzzle · {pieceCount} pieces</button>
      : <p role="status">Loading your puzzles…</p>}
  </main>
}
