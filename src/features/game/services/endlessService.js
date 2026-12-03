import { loadFirestore } from '../../../shared/services/firebaseFirestore'
import { persistence } from '../../../shared/services/persistenceAdapter'
import { getLocalLevels } from '../../levels/data/localLevels'

export function validateEndlessLayout(layout) {
  const regions = layout?.regions
  if (!Array.isArray(regions) || !regions.length || regions.length > 64) throw new Error('Choose between 1 and 64 sections.')
  let area = 0
  for (let index = 0; index < regions.length; index++) {
    const region = regions[index]
    if (!region || !['x', 'y', 'width', 'height'].every((key) => Number.isFinite(region[key]))
      || region.x < 0 || region.y < 0 || region.width <= 0 || region.height <= 0
      || region.x + region.width > 1.000001 || region.y + region.height > 1.000001
      || !Number.isInteger(region.pieceCount) || region.pieceCount < 1 || region.pieceCount > 5000) {
      throw new Error(`Section ${index + 1} needs valid image bounds and 1–5,000 pieces.`)
    }
    for (const previous of regions.slice(0, index)) {
      const width = Math.min(region.x + region.width, previous.x + previous.width) - Math.max(region.x, previous.x)
      const height = Math.min(region.y + region.height, previous.y + previous.height) - Math.max(region.y, previous.y)
      if (width > 0.000001 && height > 0.000001) throw new Error('Sections overlap. Give each section its own part of the picture.')
    }
    area += region.width * region.height
  }
  if (Math.abs(area - 1) > 0.00001) throw new Error('Cover the whole picture before saving. Fill gaps or use the four-section layout.')
  return { version: 1, regions: regions.map(({ x, y, width, height, pieceCount }) => ({ x, y, width, height, pieceCount })) }
}

export async function getEndlessLayout(levelId) {
  let layout
  if (persistence.isRemote) {
    const sdk = await loadFirestore()
    if (!sdk) throw new Error('Connect Firebase to load puzzle sections.')
    const snapshot = await sdk.getDoc(sdk.doc(sdk.firestore, 'levels', levelId))
    layout = snapshot.data()?.endlessLayout
  } else {
    layout = JSON.parse(persistence.getItem(`jigsawmult:endless-layout:${levelId}`) || 'null')
  }
  if (!layout) return null
  return { ...validateEndlessLayout(layout), updatedAt: Number(layout.updatedAt) || 0 }
}

export async function saveEndlessLayout(levelId, layout, isAdmin) {
  if (!isAdmin) throw new Error('Only an administrator can edit puzzle sections.')
  const level = getLocalLevels().find((item) => item.id === levelId)
  if (!level) throw new Error('Choose a puzzle from your catalog.')
  const saved = { ...validateEndlessLayout(layout), updatedAt: Date.now() }
  if (persistence.isRemote) {
    const sdk = await loadFirestore()
    if (!sdk) throw new Error('Connect Firebase to save puzzle sections.')
    const target = sdk.doc(sdk.firestore, 'levels', levelId)
    const existing = await sdk.getDoc(target)
    await sdk.setDoc(target, existing.exists() ? { endlessLayout: saved } : {
      title: level.title, pieceCount: level.pieceCount, difficulty: level.difficulty, imageURL: level.imageURL,
      endlessLayout: saved,
    }, { merge: true })
  } else {
    if (!import.meta.env.DEV) throw new Error('Connect Firebase to publish puzzle sections.')
    persistence.setItem(`jigsawmult:endless-layout:${levelId}`, JSON.stringify(saved))
  }
  return saved
}
