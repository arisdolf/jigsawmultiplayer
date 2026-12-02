import { loadFirestore } from '../../../shared/services/firebaseFirestore.js'
import { persistence } from '../../../shared/services/persistenceAdapter'
import { getLocalLevels } from '../data/localLevels'
const DEMO_LEVELS_KEY = 'jigsawmult-demo-levels'

function withStoredStats(level, saved) {
  if (!saved) return level
  const completionCount = Number(saved.completionCount)
  return {
    ...level,
    ...(Number.isFinite(completionCount) ? { completionCount } : {}),
    ...(saved.bestTimeSeconds != null ? { bestTimeSeconds: saved.bestTimeSeconds } : {}),
  }
}

export async function getLevels() {
  const local = getLocalLevels()

  if (persistence.isRemote) {
    try {
      const firestoreSdk = await loadFirestore()
      if (!firestoreSdk) return local
      const { collection, getDocs, orderBy, query, firestore } = firestoreSdk
      const snapshot = await getDocs(query(collection(firestore, 'levels'), orderBy('order', 'asc')))
      const remote = snapshot.docs.map((level) => ({ id: level.id, ...level.data() }))
      const remoteById = new Map(remote.map((level) => [level.id, level]))
      return local.map((level) => withStoredStats(level, remoteById.get(level.id)))
    } catch (error) {
      if (!local.length) throw error
    }
  }

  if (!persistence.isRemote) {
    try {
      const saved = JSON.parse(persistence.getItem(DEMO_LEVELS_KEY) || 'null')
      const savedById = new Map(Array.isArray(saved) ? saved.map((level) => [level.id, level]) : [])
      return local.map((level) => withStoredStats(level, savedById.get(level.id)))
    } catch { /* use bundled levels */ }
  }
  return local
}

export async function saveLevel(level, isAdmin) {
  if (!isAdmin) throw new Error('Only an administrator can edit levels.')
  return persistence.run({
    remote: async () => {
      const editable = { ...level }
      delete editable.completionCount
      delete editable.bestTimeSeconds
      const firestoreSdk = await loadFirestore()
      if (!firestoreSdk) throw new Error('Connect Firebase to publish levels.')
      const { doc, setDoc, firestore } = firestoreSdk
      await setDoc(doc(firestore, 'levels', level.id), { ...editable, updatedAt: Date.now() }, { merge: true })
      return level
    },
    local: async () => {
      if (!import.meta.env.DEV) throw new Error('Connect Firebase to publish levels.')
      const saved = persistence.getItem(DEMO_LEVELS_KEY)
      const levels = saved ? JSON.parse(saved) : getLocalLevels()
      const next = levels.some((item) => item.id === level.id)
        ? levels.map((item) => (item.id === level.id ? { ...item, ...level } : item))
        : [...levels, level]
      persistence.setItem(DEMO_LEVELS_KEY, JSON.stringify(next))
      return level
    },
  })
}


