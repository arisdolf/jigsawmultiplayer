import { describe, expect, it, vi } from 'vitest'
vi.mock('../src/shared/services/firebaseFirestore', () => ({ loadFirestore: vi.fn() }))
vi.mock('../src/shared/services/persistenceAdapter', () => ({ persistence: {} }))
import { validateEndlessLayout } from '../src/features/game/services/endlessService'

const left = { x: 0, y: 0, width: .5, height: 1, pieceCount: 25 }
const right = { ...left, x: .5 }
describe('Endless sections', () => {
  it('preserves the chosen reveal order for a complete partition', () => {
    expect(validateEndlessLayout({ regions: [right, left] }).regions).toEqual([right, left])
  })
  it('rejects missing picture areas', () => {
    expect(() => validateEndlessLayout({ regions: [left] })).toThrow('Cover the whole picture')
  })
  it('rejects overlap even when total section area equals one', () => {
    expect(() => validateEndlessLayout({ regions: [left, left] })).toThrow('overlap')
  })
  it('rejects invalid bounds and piece counts', () => {
    expect(() => validateEndlessLayout({ regions: [{ ...left, x: -1 }] })).toThrow('valid image bounds')
    expect(() => validateEndlessLayout({ regions: [{ ...left, pieceCount: 0 }] })).toThrow('valid image bounds')
  })
})
