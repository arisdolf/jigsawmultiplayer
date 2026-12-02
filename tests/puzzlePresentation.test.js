import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, ACHIEVEMENT_NAMES } from '../src/shared/utils/progress.js'
import {
  formatClockTime,
  formatDuration,
  formatElapsedTime,
  normalizeRotation,
} from '../src/features/game/utils/puzzlePresentation.js'

describe('puzzle presentation helpers', () => {
  it('normalizes supported image rotations and rejects invalid values', () => {
    expect(normalizeRotation(0)).toBe(0)
    expect(normalizeRotation('90')).toBe(90)
    expect(normalizeRotation(180)).toBe(180)
    expect(normalizeRotation(270)).toBe(270)
    expect(normalizeRotation(-90)).toBe(0)
    expect(normalizeRotation(360)).toBe(0)
    expect(normalizeRotation(45)).toBe(0)
    expect(normalizeRotation(undefined)).toBe(0)
  })

  it('formats level-card durations', () => {
    expect(formatDuration(0)).toBe('Not yet')
    expect(formatDuration(65)).toBe('1m 05s')
    expect(formatDuration(3600)).toBe('1h 0m')
  })

  it('formats elapsed game clocks', () => {
    expect(formatElapsedTime(-1)).toBe('0:00')
    expect(formatElapsedTime(65)).toBe('1:05')
    expect(formatElapsedTime(3601)).toBe('1:00:01')
  })

  it('formats chat timestamps with the existing locale clock', () => {
    const timestamp = '2026-01-02T13:05:00.000Z'
    const expected = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp))
    expect(formatClockTime(timestamp)).toBe(expected)
    expect(formatClockTime(null)).toBe('')
  })

  it('derives achievement names from achievement definitions', () => {
    expect(ACHIEVEMENT_NAMES).toEqual(Object.fromEntries(ACHIEVEMENTS.map(({ id, name }) => [id, name])))
  })
})
