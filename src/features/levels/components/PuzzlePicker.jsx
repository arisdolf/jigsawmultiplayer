import PuzzleImage from '../../game/components/PuzzleImage'
import './PuzzlePicker.css'

export default function PuzzlePicker({ levels, value, onChange, label = 'Choose a puzzle', disabled = false }) {
  return (
    <section className="puzzle-picker" aria-label={label}>
      <h2 className="puzzle-picker-label">{label}</h2>
      <div className="puzzle-picker-grid" role="radiogroup" aria-label={label}>
        {levels.map((level) => {
          const selected = level.id === value
          const image = level.thumbnailURL || level.imageURL
          return (
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${level.title}, ${level.pieceCount} pieces${selected ? ', selected' : ''}`}
              className={`puzzle-picker-card${selected ? ' is-selected' : ''}`}
              key={level.id}
              disabled={disabled || !level.isActive || level.isLocked}
              onClick={() => onChange(level.id)}
            >
              <span className="puzzle-picker-image">
                {image && <PuzzleImage level={level} fit="cover" className="puzzle-picker-art" thumbnail />}
                <span className="puzzle-picker-order">{String(level.order || 0).padStart(2, '0')}</span>
                {selected && <span className="puzzle-picker-check" aria-hidden="true">✓</span>}
              </span>
              <span className="puzzle-picker-copy">
                <strong>{level.title}</strong>
                <span>{Number(level.pieceCount || 0).toLocaleString()} pieces · {level.difficulty || 'Custom'}</span>
              </span>
            </button>
          )
        })}
        {!levels.length && <p className="puzzle-picker-empty">No puzzles are available yet.</p>}
      </div>
    </section>
  )
}
