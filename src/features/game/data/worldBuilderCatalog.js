// Add an entry for each World Builder image. The id must match the image filename.
// Example: 'forest-gate': { title: 'Forest Gate', pieceCount: 36, difficulty: 'Easy' }
export const WORLD_BUILDER_CATALOG = {}

const images = import.meta.glob('../assets/world-builder/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
})

export function getWorldBuilderLevels() {
  return Object.entries(WORLD_BUILDER_CATALOG)
    .map(([id, details], order) => {
      const imageURL = Object.entries(images).find(([path]) => {
        return path.split('/').at(-1).replace(/\.[^.]+$/, '') === id
      })?.[1]
      if (!imageURL) return null
      return {
        id: `world-${id}`,
        source: 'worldBuilder',
        order,
        title: details.title || id,
        description: details.description || '',
        imageURL,
        thumbnailURL: imageURL,
        imageAlt: details.imageAlt || details.title || id,
        imageRotation: details.imageRotation || 0,
        imageShiftUp: details.imageShiftUp || 0,
        pieceCount: details.pieceCount || 25,
        difficulty: details.difficulty || 'Easy',
        allowRotation: details.allowRotation ?? true,
        requiredLevelId: details.requires ? `world-${details.requires}` : '',
        isActive: true,
        isLocked: false,
        completionCount: 0,
      }
    })
    .filter(Boolean)
}
