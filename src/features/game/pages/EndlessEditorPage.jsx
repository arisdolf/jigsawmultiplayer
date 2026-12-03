import { useEffect, useRef, useState } from 'react'
import { getEndlessLayout, saveEndlessLayout } from '../services/endlessService.js'
import '../styles/pages/EndlessEditorPage.css'

export default function EndlessEditorPage({ levels = [], user, isAdmin, onBack }) {
  if (isAdmin !== true) return <main className="page-wrap"><p>Administrator access is required.</p><button type="button" className="text-action" onClick={onBack}>Back to modes</button></main>
  return <Editor key={user?.uid || 'admin'} levels={levels} onBack={onBack} isAdmin={isAdmin} />
}

function Editor({ levels, onBack, isAdmin }) {
  const [selection, setSelection] = useState('')
  const selected = levels.find((level) => level.id === selection) || levels[0]
  return <main className="page-wrap endless-editor">
    <header><button type="button" className="text-action" onClick={onBack}>Back to modes</button><h1>Endless editor</h1><p>Divide a picture into rectangular stages, then arrange their reveal order. Cover the whole picture without overlaps.</p></header>
    <label className="endless-editor-picture">Picture<select value={selected?.id || ''} onChange={(event) => setSelection(event.target.value)}>{levels.map((level) => <option key={level.id} value={level.id}>{level.title}</option>)}</select></label>
    {selected ? <LayoutEditor key={`${selected.id}:${selected.imageURL}`} level={selected} isAdmin={isAdmin} /> : <p>No pictures are available.</p>}
  </main>
}

function LayoutEditor({ level, isAdmin }) {
  const [regions, setRegions] = useState([])
  const [active, setActive] = useState(0)
  const [draft, setDraft] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)
  const [imageSize, setImageSize] = useState(null)
  const [imageFailed, setImageFailed] = useState(false)
  const mounted = useRef(false)
  const start = useRef(null)
  useEffect(() => {
    mounted.current = true
    let current = true
    getEndlessLayout(level.id).then((layout) => {
      if (current) { setRegions(layout?.regions || []); setLoading(false) }
    }).catch((failure) => {
      if (current) { setError(failure.message || 'Could not load this layout.'); setLoadFailed(true); setLoading(false) }
    })
    return () => { current = false; mounted.current = false }
  }, [level.id, retry])

  const disabled = loading || saving || loadFailed
  const selected = regions[active]
  function update(next) { setRegions(next); setError(''); setMessage('') }
  function point(event) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const snap = (value, edges) => {
      const clamped = Math.max(0, Math.min(1, value))
      const nearby = edges.find((edge) => Math.abs(edge - clamped) < 0.02)
      return nearby ?? Math.round(clamped * 10000) / 10000
    }
    return {
      x: snap((event.clientX - bounds.left) / bounds.width, [0, 1, ...regions.flatMap((region) => [region.x, region.x + region.width])]),
      y: snap((event.clientY - bounds.top) / bounds.height, [0, 1, ...regions.flatMap((region) => [region.y, region.y + region.height])]),
    }
  }
  function rectangle(end) {
    return { x: Math.min(start.current.x, end.x), y: Math.min(start.current.y, end.y), width: Math.abs(end.x - start.current.x), height: Math.abs(end.y - start.current.y), pieceCount: 25 }
  }
  function finish(event) {
    if (!start.current) return
    const region = rectangle(point(event))
    start.current = null
    setDraft(null)
    if (region.width > 0.001 && region.height > 0.001) { update([...regions, region]); setActive(regions.length) }
  }
  function move(index, direction) {
    const next = [...regions]
    ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
    update(next)
    setActive(index + direction)
  }
  async function save() {
    setSaving(true); setError(''); setMessage('')
    try {
      await saveEndlessLayout(level.id, { version: 1, regions }, isAdmin)
      if (mounted.current) setMessage('Layout saved. The stages are ready for Endless play.')
    } catch (failure) {
      if (mounted.current) setError(failure.message || 'Could not save the layout.')
    } finally { if (mounted.current) setSaving(false) }
  }
  return <>
    {loading && <p role="status">Loading layout…</p>}
    {error && <p role="alert" className="endless-editor-error">{error}</p>}
    {loadFailed && <button type="button" className="text-action" onClick={() => { setLoading(true); setLoadFailed(false); setError(''); setRetry((value) => value + 1) }}>Retry loading</button>}
    <div className="endless-editor-columns">
      <section aria-label="Draw stages">
        <p>Drag across the image to add a stage. Edges snap to nearby stage boundaries. The source image is shown without rotation.</p>
        <div className="endless-editor-canvas" style={{ touchAction: disabled ? 'auto' : 'none' }}
          onPointerDown={(event) => { if (disabled || !imageSize || imageFailed || event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); start.current = point(event); setDraft(null) }}
          onPointerMove={(event) => { if (start.current) setDraft(rectangle(point(event))) }} onPointerUp={finish}
          onPointerCancel={() => { start.current = null; setDraft(null) }}>
          <img src={level.imageURL} alt={level.imageAlt || level.title} draggable={false} onLoad={(event) => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} onError={() => setImageFailed(true)} />
          {[...regions, ...(draft ? [draft] : [])].map((region, index) => <span key={index} className={`endless-editor-region ${index === active ? 'is-active' : ''}`} style={{ left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%` }}><b>{index + 1}</b></span>)}
        </div>
        {imageFailed && <p role="alert">The picture could not be loaded. Choose another picture or reload the page.</p>}
        <button type="button" className="text-action" disabled={disabled} onClick={() => { update([...regions, { x: 0, y: 0, width: 1, height: 1, pieceCount: 25 }]); setActive(regions.length) }}>Add stage using coordinates</button>
        {!regions.length && <button type="button" className="text-action" disabled={disabled} onClick={() => { update([{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0, y: 0.5 }, { x: 0.5, y: 0.5 }].map((position) => ({ ...position, width: 0.5, height: 0.5, pieceCount: 25 }))); setActive(0) }}>Start with four equal sections</button>}
      </section>
      <section className="endless-editor-stages" aria-label="Stage order">
        <h2>Stage order</h2>
        {!regions.length && <p>No stages yet. Draw the first rectangle or add one using coordinates.</p>}
        <ol>{regions.map((region, index) => <li key={index} className={active === index ? 'is-active' : ''}>
          <button type="button" aria-pressed={active === index} onClick={() => setActive(index)}>Stage {index + 1} · {region.pieceCount} pieces</button>
          <div className="endless-editor-stage-actions"><button type="button" aria-label={`Move stage ${index + 1} up`} disabled={disabled || index === 0} onClick={() => move(index, -1)}>Up</button><button type="button" aria-label={`Move stage ${index + 1} down`} disabled={disabled || index === regions.length - 1} onClick={() => move(index, 1)}>Down</button><button type="button" aria-label={`Delete stage ${index + 1}`} disabled={disabled} onClick={() => { update(regions.filter((_, item) => item !== index)); setActive(Math.max(0, Math.min(active, regions.length - 2))) }}>Delete</button></div>
        </li>)}</ol>
        {selected && <fieldset disabled={disabled}><legend>Stage {active + 1}</legend><p>Coordinates range from 0 to 1. For example, width 0.5 covers half the image.</p><div className="endless-editor-fields">{['x', 'y', 'width', 'height', 'pieceCount'].map((field) => <label key={field}>{field === 'pieceCount' ? 'Pieces' : field}<input type="number" min={field === 'pieceCount' ? 1 : 0} max={field === 'pieceCount' ? 5000 : 1} step={field === 'pieceCount' ? 1 : 0.0001} value={selected[field]} onChange={(event) => update(regions.map((region, index) => index === active ? { ...region, [field]: event.target.value === '' ? '' : Number(event.target.value) } : region))} /></label>)}</div>
          {imageSize && selected.width > 0 && selected.height > 0 && <figure className="endless-editor-preview"><svg viewBox={`${selected.x * imageSize.width} ${selected.y * imageSize.height} ${selected.width * imageSize.width} ${selected.height * imageSize.height}`} role="img" aria-label={`Stage ${active + 1} crop preview`}><image href={level.imageURL} width={imageSize.width} height={imageSize.height} /></svg><figcaption>Stage {active + 1} crop preview</figcaption></figure>}
        </fieldset>}
      </section>
    </div>
    <div><button type="button" className="button button-primary" disabled={disabled || !regions.length} onClick={save}>{saving ? 'Saving…' : 'Save layout'}</button></div>
    {message && <p role="status">{message}</p>}
  </>
}
