import { useCallback, useEffect, useMemo, useState } from 'react'
import RaceBoard from '../components/RaceBoard'
import { getEndlessLayout } from '../services/endlessService'
import '../styles/pages/EndlessPage.css'

function readAttempt(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    return saved && typeof saved.id === 'string' && typeof saved.levelId === 'string'
      && Number.isInteger(saved.stage) && saved.stage >= 0 ? saved : null
  } catch { return null }
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The picture could not load. Please try again.'))
    image.src = url
  })
}

function cropImage(image, region) {
  const width = image.naturalWidth * region.width
  const height = image.naturalHeight * region.height
  const scale = Math.min(1, 2048 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  canvas.getContext('2d').drawImage(image, image.naturalWidth * region.x, image.naturalHeight * region.y,
    width, height, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL()
}

function makeOverview(image, regions, completed, rotation) {
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  const quarterTurn = rotation % 180 !== 0
  canvas.width = quarterTurn ? height : width
  canvas.height = quarterTurn ? width : height
  const context = canvas.getContext('2d')
  context.fillStyle = '#202b30'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate(rotation * Math.PI / 180)
  context.translate(-width / 2, -height / 2)
  regions.forEach((region, index) => {
    const x = region.x * width
    const y = region.y * height
    const w = region.width * width
    const h = region.height * height
    if (index < completed) {
      context.drawImage(image, region.x * image.naturalWidth, region.y * image.naturalHeight,
        region.width * image.naturalWidth, region.height * image.naturalHeight, x, y, w, h)
    } else {
      context.strokeStyle = '#819094'
      context.strokeRect(x, y, w, h)
    }
  })
  return canvas.toDataURL()
}

export default function EndlessPage(props) {
  return <EndlessSession key={props.user?.uid || 'local'} {...props} uid={props.user?.uid || 'local'} />
}

function EndlessSession({ levels, uid, isAdmin, onBack, onEdit }) {
  const storageKey = `jigsawmult:endless:${uid}`
  const [attempt, setAttempt] = useState(() => readAttempt(storageKey))
  const [selection, setSelection] = useState('')
  const available = levels.filter((level) => level.isActive && !level.isLocked)
  const selected = available.find((level) => level.id === selection) || available[0]
  const playing = available.find((level) => level.id === attempt?.levelId)

  function chooseAnother() {
    try { localStorage.removeItem(storageKey) } catch { /* Storage is optional. */ }
    setAttempt(null)
  }

  return <main className="page-wrap endless-page">
    <header><button type="button" className="text-action" onClick={onBack}>Back to modes</button>
      <h1>Endless</h1><p>One picture, one region at a time. Complete each puzzle to reveal the whole scene.</p></header>
    {!attempt ? <section className="endless-setup">
      <label>Picture<select value={selected?.id || ''} onChange={(event) => setSelection(event.target.value)}>
        {available.map((level) => <option key={level.id} value={level.id}>{level.title}</option>)}
      </select></label>
      {!selected && <p>No puzzles are available yet.</p>}
      <div className="endless-actions"><button type="button" className="button button-primary" disabled={!selected}
        onClick={() => setAttempt({ id: crypto.randomUUID(), levelId: selected.id, stage: 0 })}>Start Endless</button>
        {isAdmin && selected && <button type="button" className="text-action" onClick={() => onEdit(selected.id)}>Edit region layout</button>}</div>
    </section> : playing ? <EndlessLoader key={`${attempt.id}:${playing.imageURL}:${playing.imageRotation || 0}`}
      level={playing} attempt={attempt} uid={uid} storageKey={storageKey} onChoose={chooseAnother}
      onRestart={() => setAttempt({ id: crypto.randomUUID(), levelId: playing.id, stage: 0 })}
      onEdit={isAdmin ? () => onEdit(playing.id) : undefined} />
      : <section><p role="status">The saved puzzle is not available.</p><button type="button" className="text-action" onClick={chooseAnother}>Choose another puzzle</button></section>}
  </main>
}

function EndlessLoader({ level, ...props }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    async function prepare() {
      try {
        const layout = await getEndlessLayout(level.id)
        if (!layout) {
          if (!cancelled) setResult({ layout: null })
          return
        }
        const image = await loadImage(level.imageURL)
        const crops = layout.regions.map((region) => cropImage(image, region))
        if (!cancelled) setResult({ layout, image, crops })
      } catch (failure) {
        if (!cancelled) setError(failure.message || 'Could not prepare this puzzle. Please try again.')
      }
    }
    void prepare()
    return () => { cancelled = true }
  }, [level.id, level.imageURL])

  if (result?.layout) return <EndlessPlay {...props} level={level} {...result} />
  return <section className="endless-setup">
    <p role={error ? 'alert' : 'status'}>{error || (result ? 'This picture does not have an Endless layout yet. Choose another picture or ask an admin to add regions.' : 'Preparing your regions…')}</p>
    <div className="endless-actions">
      {error && <button type="button" className="button button-primary" onClick={props.onRestart}>Try again</button>}
      {result && props.onEdit && <button type="button" className="button button-primary" onClick={props.onEdit}>Create region layout</button>}
      <button type="button" className="text-action" onClick={props.onChoose}>Choose another puzzle</button>
    </div>
  </section>
}

function EndlessPlay({ level, layout, image, crops, attempt, uid, storageKey, onChoose, onRestart }) {
  const identity = JSON.stringify([layout.version, layout.updatedAt, layout.regions, level.imageURL, level.imageRotation || 0])
  const changed = Boolean(attempt.identity && attempt.identity !== identity)
  const [session, setSession] = useState(() => ({
    ...attempt, identity,
    id: changed ? crypto.randomUUID() : attempt.id,
    stage: changed || attempt.stage > layout.regions.length ? 0 : attempt.stage,
  }))
  const [readyStage, setReadyStage] = useState(-1)
  const stage = session.stage
  const complete = stage === layout.regions.length
  const overview = useMemo(() => makeOverview(image, layout.regions, stage, level.imageRotation || 0),
    [image, layout.regions, stage, level.imageRotation])
  const stageLevel = useMemo(() => complete ? null : ({ ...level,
    id: `${level.id}-region-${stage}`, imageURL: crops[stage], thumbnailURL: crops[stage],
    pieceCount: layout.regions[stage].pieceCount,
  }), [complete, level, stage, crops, layout.regions])

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(session)) } catch { /* Play remains available without storage. */ }
  }, [session, storageKey])

  const onReady = useCallback((ready) => setReadyStage(ready ? stage : -1), [stage])
  const onFinish = useCallback(() => {
    setSession((current) => current.stage === stage && stage < layout.regions.length
      ? { ...current, stage: stage + 1 } : current)
  }, [stage, layout.regions.length])

  return <>
    {changed && <p role="status">This layout has changed. A fresh puzzle has started.</p>}
    <section className="endless-status"><div><h2>{level.title}</h2>
      <p role="status">{complete ? 'The whole picture is complete!' : `Region ${stage + 1} of ${layout.regions.length}${readyStage === stage ? ' · Ready to solve' : ' · Preparing board…'}`}</p></div>
      <p>{stage} of {layout.regions.length} regions revealed</p></section>
    <figure className="endless-overview"><img src={overview} alt={`${stage} completed regions of ${level.title}; unfinished regions are hidden`} />
      <figcaption>{complete ? 'Your completed picture' : 'Each finished region reveals more of the picture.'}</figcaption></figure>
    {!complete && <RaceBoard key={`${session.id}:${stage}`} code={`endless-${session.id}-${stage}`} uid={uid}
      level={stageLevel} publishProgress={false} onReadyChange={onReady} disabled={readyStage !== stage} onFinish={onFinish} />}
    <div className="endless-actions"><button type="button" className="button button-primary" onClick={onRestart}>{complete ? 'Play again' : 'Restart picture'}</button>
      <button type="button" className="text-action" onClick={onChoose}>Choose another puzzle</button></div>
  </>
}
