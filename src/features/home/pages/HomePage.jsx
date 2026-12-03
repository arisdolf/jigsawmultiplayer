import { ArrowRight, ArrowUpRight, Check, Compass, Heart, MoveRight, Puzzle, Sparkles, Star, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { IMAGE_ERROR_PLACEHOLDER, setImageFallback } from '../../../shared/utils/imageFallback'
import { normalizeRotation } from '../../game/utils/puzzlePresentation'
import LevelCard, { LevelCardSkeleton } from '../../levels/components/LevelCard'
import '../styles/pages/HomePage.css'
import '../styles/pages/HomePage.mobile.css'

export default function HomePage({
  levels,
  loading,
  error,
  recentLevels = [],
  recentLevelCount = recentLevels.length,
  authLoading = false,
  onPlay,
  onJoinRoom,
  onModes,
  onTogether,
  onBrowse,
  onRetry,
}) {
  const [featuredImageSize, setFeaturedImageSize] = useState(null)
  const recentLevel = recentLevels[0] || null
  const featured = recentLevel || levels.find((level) => level.isActive && !level.isLocked) || levels[0]
  const featuredRotation = normalizeRotation(featured?.imageRotation)
  const featuredImageURL = featured?.thumbnailURL || featured?.imageURL
  const measuredImage = featuredImageSize?.url === featuredImageURL ? featuredImageSize : null
  const imageAspect = measuredImage ? measuredImage.width / measuredImage.height : 1.5
  const featuredAspect = featuredRotation % 180 ? 1 / imageAspect : imageAspect

  function rememberFeaturedImage(event) {
    const image = event.currentTarget
    if (!image.naturalWidth || !image.naturalHeight || image.dataset.imageFallback === 'true' || image.src === IMAGE_ERROR_PLACEHOLDER) return
    setFeaturedImageSize({ url: featuredImageURL, width: image.naturalWidth, height: image.naturalHeight })
  }

  return (
    <main className="home-page">
      <section className="home-hero">
        <div className="hero-copy">
          <div className="hero-welcome"><span className="welcome-flower"><Sparkles size={15} /></span><span>A little room for the good stuff</span></div>
          <h1>Put the world<br />back <em>together.</em></h1>
          <p className="hero-description">Meet your people at the puzzle table. Find the edge pieces, trade a few stories, and take your time.</p>
          {loading && <p className="puzzles-loading-status" role="status" aria-live="polite"><span className="live-dot" aria-hidden="true" /> Puzzles are loading…</p>}
          <div className="hero-actions">
            <button className="button button-primary button-large" type="button" onClick={() => featured && onPlay(featured)} disabled={!featured || loading || authLoading}>
              <Puzzle size={19} /> {recentLevel ? 'Continue' : 'Play now'} <ArrowRight size={18} />
            </button>
            <button className="button button-outline button-large" type="button" onClick={onJoinRoom} disabled={authLoading}>
              <UsersRound size={18} /> Join a room
            </button>
          </div>
          <button type="button" className="browse-link" onClick={onBrowse}>Browse all {levels.length} puzzles <MoveRight size={15} /></button>
          <button type="button" className="browse-link" onClick={onModes}>Explore game modes <MoveRight size={15} /></button>
          <div className="hero-small-note"><span className="live-dot" /> A seat is always open</div>
        </div>

        <div className="hero-art" style={{ aspectRatio: featuredAspect }} aria-busy={loading} aria-label={loading ? 'Loading featured puzzle' : featured ? `Featured puzzle: ${featured.title}` : 'Puzzle room'}>
          {loading ? (
            <div className="hero-art-loading" aria-hidden="true">
              <div className="hero-art-topline" aria-hidden="true">
                <span className="hero-art-tag">PUZZLE PREVIEW</span>
                <span className="hero-art-index"><span className="data-skeleton hero-index-skeleton" /></span>
              </div>
              <div className="hero-art-caption" aria-hidden="true">
                <div>
                  <p>Your next picture</p>
                  <span className="data-skeleton hero-title-skeleton" />
                  <span className="data-skeleton hero-meta-skeleton" />
                </div>
                <button className="hero-art-play" type="button" disabled><ArrowUpRight size={19} /></button>
              </div>
            </div>
          ) : featured ? (
            <>
              <div className="hero-image-frame"><img className={featuredRotation % 180 ? 'is-quarter-turn' : undefined} src={featuredImageURL || IMAGE_ERROR_PLACEHOLDER} alt={featured.imageAlt || ''} onLoad={rememberFeaturedImage} onError={setImageFallback} style={{ '--level-image-rotation': `${featuredRotation}deg` }} /></div>
              <div className="hero-image-wash" />
              <div className="hero-art-topline"><span className="hero-art-tag"><Star className="tiny-sparkle" size={13} aria-hidden="true" /> {recentLevel ? 'LAST PLAYED' : "TODAY'S PUZZLE"}</span><span className="hero-art-index">{String(featured.order).padStart(2, '0')} / {levels.length}</span></div>
              <div className="hero-art-caption"><div><p>{recentLevel ? 'Pick up where you left off' : 'Start with something lovely'}</p><h2>{featured.title}</h2><span>{featured.pieceCount.toLocaleString()} pieces <i /> {featured.difficulty}</span></div><button type="button" className="hero-art-play" aria-label={`Play ${featured.title}`} onClick={() => onPlay(featured)}><ArrowUpRight size={19} /></button></div>

            </>
          ) : (
            <div className="hero-art-empty"><Puzzle size={42} /><strong>Your next table is taking shape.</strong><span>{error || 'Connect Firebase or load the local puzzle library to begin.'}</span>{error && <button type="button" className="button button-quiet" onClick={onRetry}>Try again</button>}</div>
          )}
          <Sparkles className="hero-doodle doodle-one" size={25} aria-hidden="true" />
          <Star className="hero-doodle doodle-two" size={20} aria-hidden="true" />
        </div>
      </section>

      <section className="join-strip" aria-label="Shared table">
        <div className="join-strip-copy"><span className="join-key-icon"><UsersRound size={20} /></span><div><strong>Our table is always set</strong><span>Our table is for two; rooms support groups up to eight.</span></div></div>
        <button type="button" className="button button-dark" onClick={onTogether}>Open our table <ArrowRight size={16} /></button>
      </section>

      {(recentLevels.length > 1 || (loading && recentLevelCount > 1)) && (
        <section className="recent-section" aria-labelledby="recent-title">
          <div className="section-title-row"><div><p className="section-eyebrow">PICK UP WHERE YOU LEFT OFF</p><h2 id="recent-title">Recently played</h2></div></div>
          <div className="recent-row">
            {loading && recentLevels.length < 2
              ? Array.from({ length: Math.min(recentLevelCount - 1, 5) }, (_, index) => (
                <div key={index} className="recent-card recent-card-skeleton" aria-hidden="true">
                  <span className="recent-thumb"><span className="data-skeleton" /></span>
                  <span className="recent-info"><i className="data-skeleton" /><i className="data-skeleton" /><i className="data-skeleton" /></span>
                </div>
              ))
              : recentLevels.slice(1).map((level) => {
                const rotation = normalizeRotation(level.imageRotation)
                return (
                  <button key={level.id} type="button" className="recent-card" onClick={() => onPlay(level)} aria-label={`Continue ${level.title}`}>
                    <span className="recent-thumb">
                      <img
                        className={rotation % 180 ? 'is-quarter-turn' : undefined}
                        src={level.thumbnailURL || IMAGE_ERROR_PLACEHOLDER}
                        alt=""
                        loading="lazy"
                        onError={setImageFallback}
                        style={{
                          '--level-image-rotation': `${rotation}deg`,
                          '--level-image-shift-up': `${Number(level.imageShiftUp) || 0}px`,
                          objectPosition: `50% calc(50% - ${Number(level.imageShiftUp) || 0}px)`,
                        }}
                      />
                      {level.completed && <span className="recent-badge is-done"><Check size={12} /> Finished</span>}
                    </span>
                    <span className="recent-info">
                      <strong>{level.title}</strong>
                      <small>{level.pieceCount.toLocaleString()} pieces · {level.difficulty}</small>
                      <span className="recent-cta">{level.completed ? 'Play again' : 'Continue'} <ArrowUpRight size={14} /></span>
                    </span>
                  </button>
                )
              })}
          </div>
        </section>
      )}

      {loading ? (
        <section className="featured-section" aria-labelledby="featured-title" aria-busy="true">
          <div className="section-title-row">
            <div><p className="section-eyebrow">LITTLE WORLDS TO WANDER INTO</p><h2 id="featured-title">Pick a little scene</h2></div>
            <button className="text-action" type="button" onClick={onBrowse}>See the whole shelf <ArrowRight size={16} /></button>
          </div>
          <div className="level-grid home-level-grid" aria-label="Loading puzzle library">
            {[1, 2, 3].map((item) => <LevelCardSkeleton key={item} compact />)}
          </div>
        </section>
      ) : error ? (
        <section className="home-library-error"><p>{error}</p><button type="button" className="text-action" onClick={onRetry}>Reload puzzle library <ArrowRight size={15} /></button></section>
      ) : (
        <section className="featured-section" aria-labelledby="featured-title">
          <div className="section-title-row"><div><p className="section-eyebrow">LITTLE WORLDS TO WANDER INTO</p><h2 id="featured-title">Pick a little scene</h2></div><button className="text-action" type="button" onClick={onBrowse}>See the whole shelf <ArrowRight size={16} /></button></div>
          <div className="level-grid home-level-grid">
            {levels.slice(0, 3).map((level) => <LevelCard key={level.id} level={level} completed={Boolean(level.completed)} bestTime={level.bestTime} compact onPlay={onPlay} interactionDisabled={authLoading} />)}
          </div>
        </section>
      )}

      <section className="home-lower-grid">
        <div className="how-it-works">
          <div className="section-title-row"><div><p className="section-eyebrow">NOT MUCH TO LEARN</p><h2>Make yourself at home</h2></div></div>
          <div className="steps-row">
            <div className="step"><span className="step-mark"><Compass size={19} /></span><div><strong>Pick a picture</strong><p>Find a scene that feels like today.</p></div></div>
            <span className="step-connector" aria-hidden="true"><MoveRight size={18} /></span>
            <div className="step"><span className="step-mark step-coral"><UsersRound size={19} /></span><div><strong>Invite your people</strong><p>Send a little code. They can join from anywhere.</p></div></div>
            <span className="step-connector" aria-hidden="true"><MoveRight size={18} /></span>
            <div className="step"><span className="step-mark step-beige"><Check size={19} /></span><div><strong>Find the fit</strong><p>Every piece lands on the same shared board.</p></div></div>
          </div>
        </div>
      </section>
      <footer className="page-footer"><span>JigsawMult</span><span>Take your time. Find your people. <Heart size={13} fill="currentColor" /></span></footer>
    </main>
  )
}
