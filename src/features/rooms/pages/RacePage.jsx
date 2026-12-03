import { useCallback, useEffect, useRef, useState } from 'react'
import RaceBoard from '../../game/components/RaceBoard'
import { createRace, finishRace, joinRace, readyRace, watchRace } from '../services/raceService'
import { copyTextWithFallback } from '../utils/sharedTable'
import '../styles/pages/RacePage.css'

export default function RacePage({ user, levels, onBack, onSignIn }) {
  if (!user?.uid || user.isAnonymous || user.isGuest) return (
    <main className="page-wrap race-page">
      <h1>Race</h1>
      <p>Sign in to race a friend on the same puzzle.</p>
      <button className="button button-primary" onClick={onSignIn}>Sign in</button>
    </main>
  )
  return <RaceSession key={user.uid} uid={user.uid} levels={levels} onBack={onBack} />
}

function RaceSession({ uid, levels, onBack }) {
  const storageKey = `jigsawmult:race:${uid}`
  const [code, setCode] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey) || ''
      return /^[A-HJ-NP-Z2-9]{6}$/.test(saved) ? saved : ''
    } catch { return '' }
  })
  const [entry, setEntry] = useState('')
  const [selection, setSelection] = useState('')
  const [race, setRace] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const [keepSolving, setKeepSolving] = useState(false)
  const [boardReady, setBoardReady] = useState(false)
  const [finishError, setFinishError] = useState('')
  const submitting = useRef(false)
  const [now, setNow] = useState(() => Date.now())
  const startAt = race?.startAt
  const offset = race?.serverTimeOffset || 0

  useEffect(() => {
    if (!code) return undefined
    return watchRace(code, (next) => {
      if (!next || !next.players?.[uid]) {
        setRace(null)
        setError('This race is unavailable. Leave and enter another code.')
        return
      }
      setRace(next)
      setNow(Date.now())
    }, (reason) => setError(reason.message || 'Could not load this race.'))
  }, [code, uid])

  useEffect(() => {
    if (!startAt) return undefined
    const timer = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time + offset >= startAt) clearInterval(timer)
    }, 100)
    return () => clearInterval(timer)
  }, [startAt, offset])

  function remember(next) {
    try {
      if (next) sessionStorage.setItem(storageKey, next)
      else sessionStorage.removeItem(storageKey)
    } catch { /* Players can also rejoin with the code. */ }
    setCode(next)
  }

  async function perform(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() } catch (reason) {
      setError(reason.message || 'Could not update the race. Please try again.')
    } finally { setBusy(false) }
  }

  const submitFinish = useCallback(async () => {
    if (submitting.current) return
    submitting.current = true
    setFinishError('')
    try { await finishRace(uid, code) } catch (reason) {
      setFinishError(reason.message || 'Could not record your finish.')
    } finally { submitting.current = false }
  }, [uid, code])

  function leave() {
    remember('')
    setRace(null)
    setKeepSolving(false)
    setError('')
    setFinishError('')
    setCopyStatus('')
    onBack()
  }

  const available = levels.filter((item) => item.isActive && !item.isLocked)
  const chosen = available.find((item) => item.id === selection) || available[0]
  const level = levels.find((item) => item.id === race?.levelId)
  const seconds = startAt ? Math.max(0, Math.ceil((startAt - offset - now) / 1000)) : 0
  const started = Boolean(startAt && seconds === 0)
  const finished = Boolean(race?.finished?.[uid])
  const won = race?.winnerId === uid
  const otherWon = Boolean(race?.winnerId && !won)
  const paused = otherWon && !keepSolving && !finished
  const racers = Object.keys(race?.players || {})

  return (
    <main className="page-wrap race-page">
      <header className="race-header"><h1>Race</h1>
        <button type="button" className="text-action" onClick={leave} disabled={busy}>{code ? 'Leave race' : 'Back'}</button>
      </header>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!code ? <>
        <p>Race with up to seven friends. First to finish wins.</p>
        <div className="race-options">
          <form className="race-panel" onSubmit={(event) => {
            event.preventDefault()
            if (chosen) void perform(async () => remember(await createRace(uid, chosen.id)))
          }}>
            <h2>Host a race</h2><p>Share the invite code with up to seven friends.</p>
            <label>Puzzle<select value={chosen?.id || ''} onChange={(event) => setSelection(event.target.value)}>
              {available.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.pieceCount} pieces</option>)}
            </select></label>
            <button className="button button-primary" disabled={!chosen || busy}>Create invite code</button>
          </form>
          <form className="race-panel" onSubmit={(event) => {
            event.preventDefault()
            void perform(async () => remember(await joinRace(uid, entry)))
          }}>
            <h2>Join a friend</h2>
            <label>Invite code<input value={entry} maxLength={6} required autoCapitalize="characters" spellCheck={false}
              onChange={(event) => setEntry(event.target.value.trim().toUpperCase())} /></label>
            <button className="button button-primary" disabled={entry.length !== 6 || busy}>Join race</button>
          </form>
        </div>
      </> : !race ? <p role="status">{error ? '' : 'Opening race…'}</p> : <>
        <section className="race-panel">
          <h2>{level?.title || 'Race puzzle'}</h2>
          <div className="race-code">Invite code <strong>{code}</strong>
            <button type="button" className="text-action" onClick={async () => {
              setCopyStatus((await copyTextWithFallback(code)) === 'copied' ? 'Copied' : 'Select the code to copy it.')
            }}>Copy code</button><span role="status">{copyStatus}</span>
          </div>
          {!startAt && <>
            <p role="status">{Object.keys(race.players || {}).length} of 8 joined. {race.ready?.[uid] ? 'Waiting for everyone to get ready.' : 'Ready when your board loads.'}</p>
            <button className="button button-primary" disabled={busy || Object.keys(race.players || {}).length < 2 || !!race.ready?.[uid] || !boardReady}
              onClick={() => perform(() => readyRace(uid, code))}>{race.ready?.[uid] ? 'Ready' : 'I’m ready'}</button>
          </>}
          {seconds > 0 && <strong role="status">Starting in {seconds}…</strong>}
          {started && <div role="status">{won ? 'You won the race!' : finished ? 'You finished your puzzle!' :
            otherWon ? 'Your opponent finished first.' : 'Race on! Finish your puzzle first.'}</div>}
          {paused && <div className="race-actions"><button className="button button-primary" onClick={() => setKeepSolving(true)}>Keep solving</button>
            <button className="button" onClick={leave}>Leave race</button></div>}
          {finishError && <div role="alert">{finishError} <button className="text-action" onClick={submitFinish}>Retry saving finish</button></div>}
          {race && racers.length > 1 && <div className="race-progress-list" aria-label="Racer progress">
            {racers.filter((racerId) => racerId !== uid).map((racerId) => {
              const progress = race.progress?.[racerId]
              const percent = progress ? Math.min(100, Math.round(progress.placed / Math.max(1, progress.total) * 100)) : 0
              const total = Math.max(1, Number(progress?.total) || Number(level?.pieceCount) || 1)
              const columns = Math.ceil(Math.sqrt(total))
              const placedPieces = new Set(progress?.placedPieces || [])
              return <div className="race-progress-row" key={racerId}>
                <div><strong>Player {racers.indexOf(racerId) + 1}</strong><span>{race.finished?.[racerId] ? 'Finished' : progress ? 'Solving now' : 'Getting ready'} · {percent}%</span></div>
                <div className="race-glass-puzzle" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }} aria-label={`Opponent has placed ${progress?.placed || 0} of ${total} puzzle pieces`}>
                  {Array.from({ length: total }, (_, pieceIndex) => {
                    const row = Math.floor(pieceIndex / columns)
                    const column = pieceIndex % columns
                    return <i key={pieceIndex} className={placedPieces.has(`${row}-${column}`) ? 'is-placed' : ''} />
                  })}
                </div>
              </div>
            })}
          </div>}
        </section>
        {level && <RaceBoard key={code} level={level} code={code} uid={uid} disabled={!started || paused || finished}
          onReadyChange={setBoardReady} onFinish={submitFinish} />}
      </>}
    </main>
  )
}
