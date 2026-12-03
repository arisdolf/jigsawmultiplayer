import { useState } from 'react'
import RaceBoard from '../components/RaceBoard'
import '../styles/pages/ChaosPage.css'

export default function ChaosPage({ levels, user, onBack }) {
  const [levelId, setLevelId] = useState('')
  const [attempt, setAttempt] = useState(null)
  const [feedback, setFeedback] = useState('Disruptions start after your board is ready.')
  const available = levels.filter((level) => level.isActive && !level.isLocked)
  const selected = available.find((level) => level.id === levelId) || available[0]
  const level = available.find((item) => item.id === attempt?.levelId)
  const uid = user?.uid || 'local'

  return <main className="page-wrap chaos-page">
    <header><button className="text-action" onClick={onBack}>Back to modes</button><h1>Chaos</h1><p>Solve while loose pieces shuffle and rotate every 22–32 seconds.</p></header>
    {!attempt ? <section className="chaos-setup">
      <label>Picture<select value={selected?.id || ''} onChange={(event) => setLevelId(event.target.value)}>{available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <p>Placed pieces stay locked. The screen warns you three seconds before each disruption.</p>
      <button className="button button-primary" disabled={!selected} onClick={() => { setFeedback('Disruptions start after your board is ready.'); setAttempt({ id: crypto.randomUUID(), levelId: selected.id, complete: false }) }}>Start Chaos</button>
    </section> : level ? <>
      <section className="chaos-status" aria-live="polite"><strong>{attempt.complete ? 'Puzzle complete!' : feedback}</strong>
        {attempt.complete && <div><button className="button button-primary" onClick={() => { setAttempt(null); setFeedback('Disruptions start after your board is ready.') }}>Choose another picture</button><button className="text-action" onClick={() => setAttempt({ id: crypto.randomUUID(), levelId: level.id, complete: false })}>Play again</button></div>}
      </section>
      <RaceBoard key={attempt.id} code={`chaos-${attempt.id}`} uid={uid} level={level} publishProgress={false} chaos={!attempt.complete}
        disabled={attempt.complete} onChaos={setFeedback} onFinish={() => setAttempt((current) => current ? { ...current, complete: true } : current)} />
    </> : <p role="status">Loading puzzle…</p>}
  </main>
}
