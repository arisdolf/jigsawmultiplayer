import { ArrowLeft, ArrowRight, Brain, Circle, Clock3, Layers3, Map, Shuffle, Swords } from 'lucide-react'
import '../styles/pages/ModesPage.css'

export default function ModesPage({ onBack, onRace, onCircle, onTimeRush, onMemory, onEndless, onChaos, onWorldBuilder }) {
  return (
    <main className="page-wrap modes-page">
      <button className="text-action modes-back" onClick={onBack}><ArrowLeft size={16} /> Back home</button>
      <header><p className="section-eyebrow">PLAY YOUR WAY</p><h1>Game modes</h1><p>Choose a different way to solve your favorite puzzles.</p></header>
      <section className="modes-grid" aria-label="Available game modes">
        <article className="mode-card mode-card-ready">
          <div className="mode-card-heading"><span className="mode-icon"><Swords size={22} /></span><p className="section-eyebrow">PLAY WITH FRIENDS</p><h2>Race</h2></div>
          <p className="mode-card-copy">Race friends on matching puzzle boards. First to finish wins, and you can keep solving afterward.</p>
          <button className="button button-primary" onClick={onRace}>Open Race <ArrowRight size={16} /></button>
        </article>
        <article className="mode-card mode-card-ready"><div className="mode-card-heading"><span className="mode-icon"><Circle size={22} /></span><p className="section-eyebrow">A NEW SHAPE</p><h2>Circle Puzzle</h2></div><p className="mode-card-copy">Build a circular picture from 25 curved pieces.</p><button className="button button-primary" onClick={onCircle}>Open Circle Puzzle <ArrowRight size={16} /></button></article>
        <article className="mode-card mode-card-ready"><div className="mode-card-heading"><span className="mode-icon"><Clock3 size={22} /></span><p className="section-eyebrow">BEAT THE CLOCK</p><h2>Time Rush</h2></div><p className="mode-card-copy">Solve before time runs out. Your estimated solve time includes five extra minutes.</p><button className="button button-primary" onClick={onTimeRush}>Open Time Rush <ArrowRight size={16} /></button></article>
        <article className="mode-card mode-card-ready"><div className="mode-card-heading"><span className="mode-icon"><Brain size={22} /></span><p className="section-eyebrow">PLAY FROM MEMORY</p><h2>Memory</h2></div><p className="mode-card-copy">Study and solve for two minutes, then finish with the reference hidden.</p><button className="button button-primary" onClick={onMemory}>Open Memory <ArrowRight size={16} /></button></article>
        <article className="mode-card mode-card-ready"><div className="mode-card-heading"><span className="mode-icon"><Layers3 size={22} /></span><p className="section-eyebrow">REVEAL IN SECTIONS</p><h2>Endless</h2></div><p className="mode-card-copy">Complete one section at a time to reveal the whole picture.</p><button className="button button-primary" onClick={onEndless}>Open Endless <ArrowRight size={16} /></button></article>
        <article className="mode-card mode-card-ready"><div className="mode-card-heading"><span className="mode-icon"><Shuffle size={22} /></span><p className="section-eyebrow">EXPECT SURPRISES</p><h2>Chaos</h2></div><p className="mode-card-copy">Loose pieces shuffle and rotate with a three-second warning. Placed pieces stay safe.</p><button className="button button-primary" onClick={onChaos}>Open Chaos <ArrowRight size={16} /></button></article>
        <article className="mode-card mode-card-ready"><div className="mode-card-heading"><span className="mode-icon"><Map size={22} /></span><p className="section-eyebrow">RESTORE THE WORLD</p><h2>World Builder</h2></div><p className="mode-card-copy">Restore the map one puzzle at a time with a long-term career path.</p><button className="button button-primary" onClick={onWorldBuilder}>Open World Builder <ArrowRight size={16} /></button></article>
      </section>
    </main>
  )
}
