import { ArrowLeft, Check, LockKeyhole, MapPin, Sparkles } from 'lucide-react'
import '../styles/pages/WorldBuilderPage.css'

export default function WorldBuilderPage({ levels, completions, onBack, onModes, onLibrary, backLabel = 'Back to modes', onPlay }) {
  const ordered = [...levels].filter((level) => level.isActive).sort((a, b) => Number(a.order) - Number(b.order))
  const completedIds = new Set(completions.map((record) => record.levelId))
  const firstOpen = ordered.findIndex((level) => !completedIds.has(level.id))
  const unlockedThrough = firstOpen < 0 ? ordered.length : firstOpen
  const completed = ordered.filter((level) => completedIds.has(level.id)).length
  const progress = ordered.length ? Math.round(completed / ordered.length * 100) : 0

  return <main className="page-wrap world-page">
    <header className="world-header"><nav className="world-header-actions" aria-label="World navigation"><button className="text-action" onClick={onBack}><ArrowLeft size={16} /> {backLabel}</button>{onModes && <button type="button" className="text-action" onClick={onModes}>Game modes</button>}{onLibrary && <button type="button" className="button button-primary" onClick={onLibrary}>Your Puzzle Library</button>}</nav>
      <p className="section-eyebrow">YOUR CAREER</p><h1>World Builder</h1><p>Complete puzzles to bring each stop on the map to life.</p>
      <div className="world-progress"><span>{completed} of {ordered.length} places restored</span><progress max="100" value={progress} aria-label={`${progress}% of world restored`} /></div>
    </header>
    <section className="world-map" aria-label="Puzzle career map">
      <div className="world-path" aria-hidden="true" />
      {ordered.map((level, index) => {
        const done = completedIds.has(level.id)
        const locked = index > unlockedThrough
        const available = !locked && !done
        const photo = level.thumbnailURL || level.imageURL
        return <article className={`world-stop ${done ? 'is-done' : ''} ${locked ? 'is-locked' : ''}`} key={level.id} style={{ '--stop-index': index }}>
          <div className="world-stop-marker" aria-hidden="true">{done ? <Check size={19} /> : locked ? <LockKeyhole size={17} /> : <MapPin size={20} />}</div>
          <div className="world-stop-content">
            {photo && <img src={photo} alt="" loading="lazy" />}
            <div><span className="section-eyebrow">STOP {String(index + 1).padStart(2, '0')}</span><h2>{level.title}</h2>
              <p>{done ? 'Place restored' : locked ? 'Complete the previous puzzle to unlock this stop.' : `${level.pieceCount} pieces · ${level.difficulty}`}</p>
              {done && <span className="world-restored"><Sparkles size={14} /> Restored</span>}
              {available && <button type="button" className="button button-primary" onClick={() => onPlay(level)}>Play this puzzle</button>}
              {done && <button type="button" className="text-action" onClick={() => onPlay(level)}>Replay puzzle</button>}
            </div>
          </div>
        </article>
      })}
      {!ordered.length && <p>No catalog puzzles are available to build this world yet.</p>}
      {completed === ordered.length && ordered.length > 0 && <p className="world-finale">Every place is restored. Your world is complete!</p>}
    </section>
  </main>
}
