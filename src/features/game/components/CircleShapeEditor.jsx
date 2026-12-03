import { getPiecePath } from '../utils/puzzleEngine'

export default function CircleShapeEditor({ value, onChange, onClose }) {
  const size = value.gridSize
  const cell = 24
  const grid = { rows: size, columns: size, count: size * size, cellSize: cell, width: size * cell, height: size * cell, seed: 'circle-preview', tabDepth: value.tabDepth / 9 }
  const update = (key, number) => onChange({ ...value, [key]: number })
  return <section className="circle-shape-editor" aria-labelledby="circle-shape-title">
    <div>
      <p className="section-eyebrow">PIECE MAKER</p>
      <h2 id="circle-shape-title">Circle target setup</h2>
      <p>Choose a square piece grid. The round edge clips the solved puzzle into a circle.</p>
      <label>Pieces across <output>{size}</output>
        <input type="range" min="3" max="8" step="1" value={size} onChange={(event) => update('gridSize', Number(event.target.value))} />
      </label>
      <label>Connector depth <output>{value.tabDepth}</output>
        <input type="range" min="0" max="14" step="1" value={value.tabDepth} onChange={(event) => update('tabDepth', Number(event.target.value))} />
      </label>
      <p className="circle-shape-piece-count">{size * size} pieces</p>
      <button type="button" className="button button-primary" onClick={onClose}>Use this shape</button>
    </div>
    <svg viewBox={`-4 -4 ${size * cell + 8} ${size * cell + 8}`} role="img" aria-label={`Preview of a circle puzzle with ${size * size} pieces`}>
      <defs><clipPath id="circle-preview-mask"><circle cx={size * cell / 2} cy={size * cell / 2} r={size * cell / 2} /></clipPath></defs>
      <circle cx={size * cell / 2} cy={size * cell / 2} r={size * cell / 2} className="circle-preview-fill" />
      <g clipPath="url(#circle-preview-mask)">
        {Array.from({ length: size * size }, (_, index) => {
          const row = Math.floor(index / size)
          const column = index % size
          return <path key={index} d={getPiecePath({ row, column, width: cell, height: cell }, grid)} transform={`translate(${column * cell} ${row * cell})`} className="circle-shape-preview-piece" />
        })}
      </g>
      <circle cx={size * cell / 2} cy={size * cell / 2} r={size * cell / 2} className="circle-preview-outline" />
    </svg>
  </section>
}
