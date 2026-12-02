const BYTES_PER_PIXEL = 4
const MIB = 1024 * 1024

function coarsePointer() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}

function deviceMemoryGiB() {
  const value = typeof navigator !== 'undefined' ? Number(navigator.deviceMemory) : NaN
  return Number.isFinite(value) && value > 0 ? value : null
}

export function getCanvasMemoryBudget({ mobile = coarsePointer(), deviceMemory = deviceMemoryGiB(), sourcePixels = 0 } = {}) {
  const lowMemory = deviceMemory !== null && deviceMemory <= 2
  const constrained = mobile || (deviceMemory !== null && deviceMemory <= 4)

  let budget
  if (constrained) {
    budget = {
      mobile,
      targetBytes: lowMemory ? 96 * MIB : 128 * MIB,
      maxSpritePixels: lowMemory ? 3e6 : 7e6,
      maxBoardPixels: lowMemory ? 2e6 : 3e6,
      maxBoardSide: lowMemory ? 1536 : 2048,
      maxScenePixels: lowMemory ? 0.7e6 : 1.5e6,
      maxSceneSide: lowMemory ? 1024 : 1536,
      maxPlacedPixels: lowMemory ? 0.7e6 : 1.5e6,
      maxPlacedSide: lowMemory ? 1024 : 1536,
      maxVisiblePixels: lowMemory ? 0.7e6 : 2e6,
      maxCanvasDpr: lowMemory ? 1 : 1.25,
    }
  } else {
    budget = {
      mobile: false,
      targetBytes: 240 * MIB,
      maxSpritePixels: 18e6,
      maxBoardPixels: 10e6,
      maxBoardSide: 3072,
      maxScenePixels: 5e6,
      maxSceneSide: 3072,
      maxPlacedPixels: 5e6,
      maxPlacedSide: 3072,
      maxVisiblePixels: 6e6,
      maxCanvasDpr: 1.75,
    }
  }

  const surfaceKeys = ['maxSpritePixels', 'maxBoardPixels', 'maxScenePixels', 'maxPlacedPixels', 'maxVisiblePixels']
  const surfacePixels = surfaceKeys.reduce((total, key) => total + budget[key], 0)
  const reservedPixels = Math.ceil((budget.targetBytes * 0.08) / BYTES_PER_PIXEL)
  const sourcePixelCount = Math.max(0, Number(sourcePixels) || 0)
  const availableSurfacePixels = Math.max(1, Math.floor(budget.targetBytes / BYTES_PER_PIXEL) - reservedPixels - sourcePixelCount)
  const scale = Math.min(1, Math.sqrt(availableSurfacePixels / surfacePixels))
  surfaceKeys.forEach((key) => {
    budget[key] = Math.max(1, Math.floor(budget[key] * scale * scale))
  })
  budget.sourceExceedsBudget = sourcePixelCount + reservedPixels >= Math.floor(budget.targetBytes / BYTES_PER_PIXEL)
  return budget
}

export function fitCanvasScale(width, height, maxPixels, maxSide = Infinity) {
  const safeWidth = Math.max(1, Number(width) || 1)
  const safeHeight = Math.max(1, Number(height) || 1)
  const safePixels = Math.max(1, Number(maxPixels) || 1)
  const sideScale = Math.max(1, Number(maxSide) || Infinity) / Math.max(safeWidth, safeHeight)
  const pixelScale = Math.sqrt(safePixels / (safeWidth * safeHeight))
  return Math.min(1, sideScale, pixelScale)
}

export function estimateCanvasBytes(pixelCount) {
  return Math.max(0, Number(pixelCount) || 0) * BYTES_PER_PIXEL
}
