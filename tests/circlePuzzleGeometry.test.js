import { describe, expect, it } from 'vitest'
import { createCirclePuzzlePieces } from '../src/features/game/utils/circlePuzzleGeometry'

describe('circle puzzle geometry', () => {
  it('creates 25 interlocking curved pieces with valid SVG paths', () => {
    const pieces = createCirclePuzzlePieces()

    expect(pieces).toHaveLength(25)
    expect(pieces.every(({ path }) => path.startsWith('M ') && path.endsWith(' Z'))).toBe(true)
    expect(pieces.every(({ path }) => !/NaN|Infinity|undefined/.test(path))).toBe(true)
    expect(pieces.slice(1).every(({ path }) => path.includes('C '))).toBe(true)
  })
})
