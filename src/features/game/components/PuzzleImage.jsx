import { useState } from 'react'
import { getPuzzleAspectRatio } from '../utils/puzzleEngine'
import { IMAGE_ERROR_PLACEHOLDER, setImageFallback } from '../../../shared/utils/imageFallback'
import { normalizeRotation } from '../utils/puzzlePresentation'
import '../styles/components/PuzzleImage.css'

export default function PuzzleImage({ level, alt, fit = 'cover', className = '', loading, onAspectChange, thumbnail = false, imageShiftUp = 0 }) {
  const rotation = normalizeRotation(level?.imageRotation)
  const quarterTurn = rotation % 180 !== 0
  const [aspect, setAspect] = useState(1.5)

  function handleLoad(event) {
    const image = event.currentTarget
    if (!image.naturalWidth || !image.naturalHeight || image.dataset.imageFallback === 'true' || image.src === IMAGE_ERROR_PLACEHOLDER) return
    const imageAspect = quarterTurn
      ? image.naturalHeight / image.naturalWidth
      : image.naturalWidth / image.naturalHeight
    const nextAspect = getPuzzleAspectRatio(level?.pieceCount, imageAspect)
    setAspect(nextAspect)
    onAspectChange?.(nextAspect)
  }

  return (
    <div className={`puzzle-image-crop is-${fit} ${className}`} style={{ '--puzzle-aspect': aspect }}>
      <div className="puzzle-image-frame" style={{ '--puzzle-rotation': `${rotation}deg` }}>
        <img
          className={quarterTurn ? 'is-quarter-turn' : undefined}
          src={(thumbnail ? level?.thumbnailURL || level?.imageURL : level?.imageURL) || IMAGE_ERROR_PLACEHOLDER}
          alt={alt ?? level?.imageAlt ?? ''}
          loading={loading}
          onLoad={handleLoad}
          onError={setImageFallback}
          style={{ objectPosition: `50% calc(50% - ${Number(imageShiftUp) || 0}px)` }}
          draggable="false"
        />
      </div>
    </div>
  )
}
