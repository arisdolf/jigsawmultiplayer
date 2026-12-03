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

  it('keeps remote levels outside the local catalog hidden', async () => {
    records(
      { id: 'extra', imageURL: 'https://puzzles.example/art.jpg', isActive: true },
      { id: 'legacy', imageURL: 'https://firebasestorage.googleapis.com/v0/b/old/o/art', isActive: true },
    )
    const levels = await getLevels()
    expect(levels.some((level) => level.id === 'extra')).toBe(false)
    expect(levels.some((level) => level.id === 'legacy')).toBe(false)
  })

  it('keeps catalog pictures and ignores remote puzzle additions and artwork edits', async () => {
    const [first] = getLocalLevels()
    records(
      { id: first.id, title: 'Edited scene', imageURL: 'https://puzzles.example/new.jpg', updatedAt: 123, isActive: false },
      { id: 'level-09', imageURL: 'https://images.unsplash.com/photo-old', updatedAt: { seconds: 123 }, isActive: true },
    )
    const levels = await getLevels()
    expect(levels.find((level) => level.id === first.id)).toMatchObject({ title: first.title, imageURL: first.imageURL, isActive: true })
    expect(levels.some((level) => level.id === 'level-09')).toBe(false)
  })

  it('keeps the catalog visible in demo mode when saving edits or custom puzzles', async () => {
    mode.remote = false
    const [first] = getLocalLevels()
    await saveLevel({ ...first, title: 'Edited scene' }, true)
    await saveLevel({ ...first, id: 'new-art', imageURL: '/pictures/new.jpg', thumbnailURL: '' }, true)
    const levels = await getLevels()
    expect(levels.find((level) => level.id === first.id)).toMatchObject({ title: first.title, imageURL: first.imageURL, thumbnailURL: first.thumbnailURL })
    expect(levels.some((level) => level.id === 'new-art')).toBe(false)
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
