import { useCallback, useEffect, useState } from 'react'
import RaceBoard from '../components/RaceBoard'
import '../styles/pages/TimeRushPage.css'

const secondsFor = (level) => Number(level.pieceCount) * 20 + 300
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export default function TimeRushPage({ levels, user, onBack }) {
  return <TimeRushSession key={user?.uid || 'local'} levels={levels} uid={user?.uid || 'local'} onBack={onBack} />
}

function TimeRushSession({ levels, uid, onBack }) {
  const storageKey = `jigsawmult:time-rush:${uid}`
  const [selection, setSelection] = useState('')
  const [attempt, setAttempt] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey))
      return saved && typeof saved.id === 'string' && typeof saved.levelId === 'string'
        && (saved.deadline === null || Number.isFinite(saved.deadline)) ? saved : null
    } catch { return null }
  })
  const [now, setNow] = useState(Date.now)
  const available = levels.filter((level) => level.isActive && !level.isLocked)
  const selected = available.find((level) => level.id === selection) || available[0]
  const playing = levels.find((level) => level.id === attempt?.levelId)
  const duration = playing ? secondsFor(playing) : 0
  const remaining = attempt?.deadline ? Math.max(0, Math.ceil((attempt.deadline - now) / 1000)) : duration

  useEffect(() => {
    try {
      if (attempt) sessionStorage.setItem(storageKey, JSON.stringify(attempt))
      else sessionStorage.removeItem(storageKey)
    } catch { /* The attempt remains playable when browser storage is unavailable. */ }
  }, [attempt, storageKey])

  useEffect(() => {
    if (!attempt?.deadline || attempt.result) return undefined
    function tick() {
      const time = Date.now()
      setNow(time)
      if (time >= attempt.deadline) {
        setAttempt((current) => current?.id === attempt.id && !current.result ? { ...current, result: 'lost' } : current)
      }
    }
    tick()
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [attempt?.id, attempt?.deadline, attempt?.result])

  const ready = useCallback((isReady) => {
    if (!isReady || !duration) return
    const time = Date.now()
    setNow(time)
    setAttempt((current) => current && !current.deadline
      ? { ...current, deadline: time + duration * 1000 } : current)
  }, [duration])

  const finish = useCallback(() => {
    const time = Date.now()
    setNow(time)
    setAttempt((current) => current?.deadline && !current.result
      ? { ...current, result: time < current.deadline ? 'won' : 'lost' } : current)
  }, [])

  function start(level) {
    setNow(Date.now())
    setAttempt({ id: `time-rush-${crypto.randomUUID()}`, levelId: level.id, deadline: null, result: null })
  }

  return <main className="page-wrap time-rush-page">
    <header><button type="button" className="text-action" onClick={onBack}>Back to modes</button><h1>Time Rush</h1><p>Finish your puzzle before the clock reaches zero.</p></header>
    {!attempt ? <section className="time-rush-setup">
      <label>Picture<select value={selected?.id || ''} onChange={(event) => setSelection(event.target.value)}>
        {available.map((level) => <option key={level.id} value={level.id}>{level.title}</option>)}
      </select></label>
      {selected && <><strong>{selected.pieceCount} pieces · {clock(secondsFor(selected))} to solve</strong>
        <p>Estimated solve time: 20 seconds per piece, plus 5 extra minutes.</p></>}
      <button type="button" className="button button-primary" disabled={!selected} onClick={() => start(selected)}>Start Time Rush</button>
    </section> : playing ? <>
      <section className={`time-rush-status ${remaining <= 60 ? 'is-urgent' : ''}`}>
        <div><h2>{playing.title}</h2><p role="status">{attempt.result === 'won' ? 'You beat the clock!' : attempt.result === 'lost' ? 'Time’s up. Try again!' : attempt.deadline ? 'The clock keeps running while you are away.' : 'Preparing your board…'}</p></div>
        <strong className="time-rush-clock" role="timer" aria-label={`${remaining} seconds remaining`}>{clock(remaining)}</strong>
      </section>
      {attempt.result && <div className="time-rush-actions"><button type="button" className="button button-primary" onClick={() => start(playing)}>Play again</button><button type="button" className="text-action" onClick={() => setAttempt(null)}>Choose another puzzle</button></div>}
      <RaceBoard key={attempt.id} code={attempt.id} uid={uid} level={playing} publishProgress={false}
        disabled={!attempt.deadline || Boolean(attempt.result) || remaining === 0} onReadyChange={ready} onFinish={finish} />
    </> : <div><p role="status">Loading the saved puzzle…</p><button type="button" className="text-action" onClick={() => setAttempt(null)}>Choose another puzzle</button></div>}
  </main>
}
