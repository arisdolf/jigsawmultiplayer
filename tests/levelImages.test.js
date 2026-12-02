import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLevels, saveLevel } from '../src/features/levels/services/levelService'
import { getLocalLevels } from '../src/features/levels/data/localLevels'

const { mode, memory, firestoreSdk, loadFirestore } = vi.hoisted(() => {
  const firestoreSdk = {
    getDocs: vi.fn(), setDoc: vi.fn(), query: vi.fn(), doc: vi.fn(), collection: vi.fn(), orderBy: vi.fn(),
    firestore: {},
  }
  return { mode: { remote: true }, memory: new Map(), firestoreSdk, loadFirestore: vi.fn() }
})

vi.mock('../src/shared/services/firebaseFirestore.js', () => ({ loadFirestore }))
vi.mock('../src/shared/services/persistenceAdapter', () => ({
  persistence: {
    get isRemote() { return mode.remote },
    run: (operations) => mode.remote ? operations.remote() : operations.local(),
    getItem: (key) => memory.get(key),
    setItem: (key, value) => memory.set(key, value),
  },
}))
const { getDocs, setDoc } = firestoreSdk

function records(...levels) {
  firestoreSdk.getDocs.mockResolvedValue({ docs: levels.map((level) => ({ id: level.id, data: () => level })) })
}

beforeEach(() => {
  loadFirestore.mockResolvedValue(firestoreSdk)
})

afterEach(() => {
  memory.clear()
  mode.remote = true
  vi.resetAllMocks()
})

describe('puzzle artwork', () => {
  it('serves bundled defaults when Firestore is unavailable', async () => {
    loadFirestore.mockRejectedValue(new Error('offline'))
    expect(await getLevels()).toEqual(getLocalLevels())
    expect(getLocalLevels()).toHaveLength(8)
    expect(loadFirestore).toHaveBeenCalledOnce()
    expect(getDocs).not.toHaveBeenCalled()
  })

  it('retains hosted custom levels and keeps old bucket-only records editable and hidden', async () => {
    records(
      { id: 'extra', imageURL: 'https://puzzles.example/art.jpg', isActive: true },
      { id: 'legacy', imageURL: 'https://firebasestorage.googleapis.com/v0/b/old/o/art', isActive: true },
    )
    const levels = await getLevels()
    expect(levels.find((level) => level.id === 'extra')).toMatchObject({ thumbnailURL: 'https://puzzles.example/art.jpg' })
    expect(levels.find((level) => level.id === 'legacy')).toMatchObject({ imageURL: '', thumbnailURL: '', isActive: false })
  })

  it('shows published Studio edits while keeping legacy seed artwork bundled', async () => {
    const [first] = getLocalLevels()
    records(
      { id: first.id, title: 'Edited scene', imageURL: 'https://puzzles.example/new.jpg', updatedAt: 123, isActive: false },
      { id: 'level-09', imageURL: 'https://images.unsplash.com/photo-old', updatedAt: { seconds: 123 }, isActive: true },
    )
    const levels = await getLevels()
    expect(levels.find((level) => level.id === first.id)).toMatchObject({ title: 'Edited scene', imageURL: 'https://puzzles.example/new.jpg', isActive: false })
    expect(levels.some((level) => level.id === 'level-09')).toBe(false)
  })

  it('round trips bundled and custom artwork and Studio edits in demo mode', async () => {
    mode.remote = false
    const [first] = getLocalLevels()
    await saveLevel({ ...first, title: 'Edited scene' }, true)
    await saveLevel({ ...first, id: 'new-art', imageURL: '/pictures/new.jpg', thumbnailURL: '' }, true)
    const levels = await getLevels()
    expect(levels.find((level) => level.id === first.id)).toMatchObject({ title: 'Edited scene', imageURL: first.imageURL, thumbnailURL: first.thumbnailURL })
    expect(levels.find((level) => level.id === 'new-art')).toMatchObject({ imageURL: '/pictures/new.jpg', thumbnailURL: '/pictures/new.jpg' })
  })

  it('writes stable bundled source paths and leaves statistics to their writer', async () => {
    const [first] = getLocalLevels()
    await saveLevel(first, true)
    const data = setDoc.mock.calls[0][1]
    expect(data.imageURL).toBe('/src/features/levels/assets/puzzles/level-01.jpg')
    expect(data.thumbnailURL).toBe('/src/features/levels/assets/puzzle-thumbnails/level-01.webp')
    expect(data).not.toHaveProperty('completionCount')
  })
})
