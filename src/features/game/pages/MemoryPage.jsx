import { useCallback, useEffect, useState } from 'react'
import RaceBoard from '../components/RaceBoard'
import '../styles/pages/MemoryPage.css'

const referenceSeconds = 120
const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export default function MemoryPage({ levels, user, onBack }) {
  return <MemorySession key={user?.uid || 'local'} levels={levels} uid={user?.uid || 'local'} onBack={onBack} />
}

function MemorySession({ levels, uid, onBack }) {
  const storageKey = `jigsawmult:memory:${uid}`
  const [selection, setSelection] = useState('')
  const [attempt, setAttempt] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey))
      return saved && typeof saved.id === 'string' && typeof saved.levelId === 'string'
        && (saved.deadline === null || Number.isFinite(saved.deadline)) && typeof saved.completed === 'boolean' ? saved : null
    } catch { return null }
  })
  const [now, setNow] = useState(Date.now)
  const available = levels.filter((level) => level.isActive && !level.isLocked)
  const selected = available.find((level) => level.id === selection) || available[0]
  const playing = levels.find((level) => level.id === attempt?.levelId)
  const deadline = attempt?.deadline
  const remaining = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : referenceSeconds
  const showReference = Boolean(deadline && remaining > 0 && !attempt?.completed)

  useEffect(() => {
    try {
      if (attempt) sessionStorage.setItem(storageKey, JSON.stringify(attempt))
      else sessionStorage.removeItem(storageKey)
    } catch { /* Keep the current game playable when storage is unavailable. */ }
  }, [attempt, storageKey])

  useEffect(() => {
    if (!deadline) return undefined
    const tick = () => setNow(Date.now())
    const timer = setInterval(() => {
      tick()
      if (Date.now() >= deadline) clearInterval(timer)
    }, 250)
    const refresh = () => tick()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [deadline])

  const ready = useCallback((isReady) => {
    if (!isReady) return
    const time = Date.now()
    setNow(time)
    setAttempt((current) => current && !current.deadline
      ? { ...current, deadline: time + referenceSeconds * 1000 } : current)
  }, [])

  const finish = useCallback(() => {
    setAttempt((current) => current && !current.completed ? { ...current, completed: true } : current)
  }, [])

  function start(level) {
    setNow(Date.now())
    setAttempt({ id: `memory-${crypto.randomUUID()}`, levelId: level.id, deadline: null, completed: false })
  }

  return <main className="page-wrap memory-page">
    <header><button type="button" className="text-action" onClick={onBack}>Back to modes</button><h1>Memory</h1><p>Study the picture while you solve. After two minutes, finish from memory.</p></header>
    {!attempt ? <section className="memory-setup">
      <label>Picture<select value={selected?.id || ''} onChange={(event) => setSelection(event.target.value)}>
        {available.map((level) => <option key={level.id} value={level.id}>{level.title}</option>)}
      </select></label>
      <p>The reference timer starts when your puzzle is ready. You can move pieces immediately.</p>
      <button type="button" className="button button-primary" disabled={!selected} onClick={() => start(selected)}>Start Memory</button>
    </section> : playing ? <>
      <section className="memory-status">
        <div><h2>{playing.title}</h2><p role="status">{attempt.completed ? 'Puzzle complete!' : !deadline ? 'Preparing your board…' : showReference ? 'Reference visible. Start solving whenever you’re ready.' : 'Reference hidden. Keep solving from memory.'}</p></div>
        {!attempt.completed && <strong className="memory-clock" role="timer" aria-label={`${remaining} seconds of reference time remaining`}>{formatTime(remaining)}</strong>}
      </section>
      <div className="memory-reference-slot">
        {showReference ? <figure className="memory-reference"><img src={playing.imageURL} alt={playing.imageAlt || playing.title} style={{ transform: `rotate(${playing.imageRotation || 0}deg)` }} /><figcaption>Reference</figcaption></figure>
          : <p>{attempt.completed ? 'You finished the picture.' : deadline ? 'Reference time has ended.' : 'Your reference appears when the board loads.'}</p>}
      </div>
      <RaceBoard key={attempt.id} code={attempt.id} uid={uid} level={playing} publishProgress={false}
        referenceVisible={showReference} disabled={!deadline || attempt.completed} onReadyChange={ready} onFinish={finish} />
      {attempt.completed && <div className="memory-actions"><button type="button" className="button button-primary" onClick={() => start(playing)}>Play again</button><button type="button" className="text-action" onClick={() => setAttempt(null)}>Choose another puzzle</button></div>}
    </> : <div><p role="status">Loading the saved puzzle…</p><button type="button" className="text-action" onClick={() => setAttempt(null)}>Choose another puzzle</button></div>}
  </main>
}
