import { expect, test } from 'vitest'
import * as progress from '../src/shared/utils/progress.js'

test('zero personal pieces earns the participation XP only', () => {
  expect(progress.xpForCompletion({ piecesPlaced: 0, placedCount: 100 })).toBe(50)
})

test('legacy achievements and private session progress form one chronological history', () => {
  const old = { id: 'old', levelId: 'one', participants: ['me'], contributions: [{ uid: 'me', piecesPlaced: 5 }], completedAt: 10, achievements: ['first-table', 'solo-solver'] }
  const recent = { id: 'recent', levelId: 'two', placedCount: 50, piecesPlaced: 0, playerCount: 2, totalTime: 25, completedAt: 20 }
  const history = progress.personalProgress([recent, old], 'me')
  expect(history.map((item) => item.id)).toEqual(['old', 'recent'])
  expect(history[0]).toMatchObject({ xpEarned: 60, achievements: old.achievements })
  expect(history[1]).toMatchObject({ xpEarned: 50, achievements: ['team-player', 'quick-fit'] })
})

test('client progress recomputes achievements instead of trusting stored values', () => {
  const [record] = progress.personalProgress([{
    id: 'forged', levelId: 'one', piecesPlaced: 1, placedCount: 1,
    playerCount: 1, totalTime: 10, completedAt: 1,
    achievements: ['master-table', 'admin-award'],
  }], 'me')

  expect(record.achievements).toEqual(['first-table', 'solo-solver', 'quick-fit'])
})
