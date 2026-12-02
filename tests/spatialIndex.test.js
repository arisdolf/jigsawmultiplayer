import { describe, expect, test } from 'vitest'
import { SpatialIndex } from '../src/features/game/utils/spatialIndex.js'

describe('SpatialIndex', () => {
  test('returns only pieces in queried buckets and expands with margin', () => {
    const index = new SpatialIndex(25)
    const nearby = { id: 'nearby', x: 10, y: 10, width: 20, height: 20 }
    const adjacent = { id: 'adjacent', x: 115, y: 10, width: 20, height: 20 }
    const distant = { id: 'distant', x: 500, y: 500, width: 20, height: 20 }
    index.insert(nearby)
    index.insert(adjacent)
    index.insert(distant)

    expect(index.query({ x: 0, y: 0, width: 50, height: 50 }).map((piece) => piece.id).sort()).toEqual(['nearby'])
    expect(index.query({ x: 0, y: 0, width: 50, height: 50 }, 100).map((piece) => piece.id).sort()).toEqual(['adjacent', 'nearby'])
  })

  test('moves a piece between buckets without leaving a stale entry behind', () => {
    const index = new SpatialIndex(25)
    const piece = { id: 'moving', x: 10, y: 10, width: 20, height: 20 }
    index.insert(piece)
    piece.x = 300
    piece.y = 300
    index.update(piece)

    expect(index.query({ x: 0, y: 0, width: 50, height: 50 })).toEqual([])
    expect(index.query({ x: 280, y: 280, width: 50, height: 50 })).toEqual([piece])
  })
})
