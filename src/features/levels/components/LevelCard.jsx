import { ArrowUpRight, Check, Clock3, LockKeyhole, UsersRound } from 'lucide-react'
import Avatar from '../../../shared/components/Avatar'
import PuzzleImage from '../../game/components/PuzzleImage'
import { formatDuration, normalizeRotation } from '../../game/utils/puzzlePresentation'
import '../styles/components/LevelCard.css'

export default function LevelCard({ level, completed = false, bestTime, compact = false, onPlay, onManage, interactionDisabled = false }) {
  const locked = Boolean(level.isLocked)
  const inactive = !level.isActive
  const disabled = locked || inactive || interactionDisabled
  const imageRotation = normalizeRotation(level.imageRotation)

  return (
    <article className={`level-card ${compact ? 'level-card-compact' : ''} ${locked || inactive ? 'level-card-locked' : ''}`}>
      <button
        type="button"
        className="level-image-button"
        onClick={() => !locked && !inactive && onPlay?.(level)}
        disabled={disabled}
        aria-label={`${level.title}, ${level.pieceCount.toLocaleString()} pieces, ${locked ? 'locked' : inactive ? 'not published' : interactionDisabled ? 'account loading' : 'play'}`}
      >
        <PuzzleImage
          key={`${level.thumbnailURL || level.imageURL}:${level.pieceCount}:${imageRotation}`}
          level={level}
          fit="cover"
          className="level-image-art"
          loading="lazy"
          thumbnail
          imageShiftUp={level.imageShiftUp}
        />
        <span className="level-number">{String(level.order || 0).padStart(2, '0')}</span>
        {locked ? <span className="level-image-status"><LockKeyhole size={14} /> Locked</span> : completed ? <span className="level-image-status is-complete"><Check size={14} /> Finished</span> : null}
        {inactive && <span className="level-inactive-overlay">Not published</span>}
        {!locked && !inactive && <span className="level-open-icon"><ArrowUpRight size={17} /></span>}
      </button>
      <div className="level-card-body">
        <div className="level-heading-line">
          <div><h3>{level.title}</h3><p>{level.description}</p></div>
          <span className={`difficulty-pill difficulty-${(level.difficulty || 'custom').toLowerCase().replaceAll(' ', '-')}`}>{level.difficulty}</span>
        </div>
        <div className="level-details-row">
          <span className="piece-count"><strong>{level.pieceCount.toLocaleString()}</strong> pieces</span>
          <span className="level-stat"><UsersRound size={14} /> {(level.completionCount || 0).toLocaleString()}</span>
          <span className="level-stat"><Clock3 size={14} /> Best {formatDuration(bestTime ?? level.bestTimeSeconds)}</span>
        </div>
        {onManage && <button type="button" className="text-action" onClick={() => onManage(level)}>Manage level <ArrowUpRight size={14} /></button>}
        {compact && level.players?.length > 0 && <div className="level-card-players">{level.players.slice(0, 3).map((player) => <Avatar key={player.uid} player={player} size="xs" />)}</div>}
      </div>
    </article>
  )
}

export function LevelCardSkeleton({ compact = false }) {
  return (
    <article className={`level-card level-card-skeleton ${compact ? 'level-card-compact' : ''}`} aria-hidden="true">
      <div className="level-image-button">
        <span className="data-skeleton level-image-placeholder" />
        <span className="data-skeleton level-number-placeholder" />
        <span className="data-skeleton level-open-placeholder" />
      </div>
      <div className="level-card-body">
        <div className="level-heading-line">
          <div className="level-skeleton-copy">
            <span className="data-skeleton level-title-placeholder" />
            <span className="data-skeleton level-description-placeholder">
              <i className="data-skeleton" />
              <i className="data-skeleton" />
            </span>
          </div>
          <span className="data-skeleton level-difficulty-placeholder" />
        </div>
        <div className="level-details-row">
          <span className="piece-count level-piece-count-placeholder"><i className="data-skeleton" /><i className="data-skeleton" /></span>
          <span className="level-stat"><i className="data-skeleton level-stat-icon-placeholder" /><i className="data-skeleton level-stat-value-placeholder" /></span>
          <span className="level-stat"><i className="data-skeleton level-stat-icon-placeholder" /><i className="data-skeleton level-stat-time-placeholder" /></span>
        </div>
      </div>
    </article>
  )
}
