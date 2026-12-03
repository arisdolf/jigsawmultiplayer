import { describe, expect, test } from 'vitest'
import {
  generatePuzzlePieces,
  getDifficultyLabel,
  getPiecePath,
  getPuzzleAspectRatio,
  isCorrectPlacement,
} from '../src/features/game/utils/puzzleEngine.js'

function cubicSegments(path, start) {
  let current = start
  return [...path.matchAll(/C (-?[\d.]+) (-?[\d.]+), (-?[\d.]+) (-?[\d.]+), (-?[\d.]+) (-?[\d.]+)/g)].map((match) => {
    const [, x1, y1, x2, y2, x, y] = match.map(Number)
    const segment = [current, [x1, y1], [x2, y2], [x, y]]
    current = [x, y]
    return segment
  })
}

function translate(segment, offsetX) {
  return segment.map(([x, y]) => [x + offsetX, y])
}

describe('puzzle engine', () => {
  test('gives both racers identical starting positions, rotations and stacking', async () => {
    const settings = { pieceCount: 25, seed: 'level-01', layoutSeed: 'RACERS', shuffleRotation: true }
    const first = await generatePuzzlePieces(settings)
    expect(await generatePuzzlePieces(settings)).toEqual(first)
    expect((await generatePuzzlePieces({ ...settings, layoutSeed: 'SECOND' })).pieces).not.toEqual(first.pieces)
  })

  test('creates matching inverse curves for neighboring pieces', async () => {
    const { grid, pieces } = await generatePuzzlePieces({ pieceCount: 2, boardWidth: 200, seed: 'interlock' })
    const left = pieces.find((piece) => piece.row === 0 && piece.column === 0)
    const right = pieces.find((piece) => piece.row === 0 && piece.column === 1)
    const leftCurves = cubicSegments(getPiecePath(left, grid), [left.width, 0]).slice(0, 8)
    const rightCurves = cubicSegments(getPiecePath(right, grid), [0, right.height]).slice(-8).map((segment) => translate(segment, right.width))

    expect(rightCurves).toHaveLength(8)
    expect(rightCurves.map((segment) => [...segment].reverse()).reverse()).toEqual(leftCurves)
  })

  test('creates a valid grid and pieces with placement targets', async () => {
    const { grid, pieces } = await generatePuzzlePieces({ pieceCount: 6, boardWidth: 600, seed: 'six-pieces' })

    expect(pieces).toHaveLength(grid.count)
    expect(grid.count).toBeGreaterThanOrEqual(6)
    expect(pieces.every((piece) => piece.targetX === piece.column * piece.width && piece.targetY === piece.row * piece.height)).toBe(true)
  })

  test('recognizes placement only inside a ten-percent tolerance', () => {
    const piece = { width: 100, height: 80, targetX: 300, targetY: 400 }

    expect(isCorrectPlacement(piece, 306, 405)).toBe(true)
    expect(isCorrectPlacement(piece, 308, 406)).toBe(false)
  })

  test('returns safe defaults for invalid aspect ratios and unknown difficulties', () => {
    expect(getPuzzleAspectRatio(0)).toBe(1.5)
    expect(getDifficultyLabel('Expert')).toBe('Expert')
    expect(getDifficultyLabel('Impossible')).toBe('Custom')
  })
})
