import { useCallback, useEffect, useMemo, useState } from 'react'
import { getLevels } from '../../features/levels/services/levelService'
import { getUserCompletions, isSharedRoomId } from '../../features/rooms/services/roomService'

const RECENT_LEVEL_KEY = 'jigsawmult-recent-level'
const RECENT_LEVELS_KEY = 'jigsawmult-recent-levels'
const EMPTY_LIST = []

function readRecentIds() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_LEVELS_KEY) || 'null')
    if (Array.isArray(list)) return list
  } catch { /* ignore */ }
  const old = localStorage.getItem(RECENT_LEVEL_KEY) // older single-level save
  return old ? [old] : []
}

const isSharedCompletion = (record) => record?.shared === true || isSharedRoomId(record?.roomId)

export function usePuzzleLibrary({ currentUserId, currentUserIdRef, authLoading, onCompletionsLoaded }) {
  const [levelRecords, setLevelRecords] = useState([])
  const [completionSnapshot, setCompletionSnapshot] = useState(null)
  const currentCompletions = currentUserId && completionSnapshot?.uid === currentUserId ? completionSnapshot : null
  const completions = currentCompletions?.records || EMPTY_LIST
  const completionsLoading = Boolean(currentUserId && (!currentCompletions || currentCompletions.loading))
  const [levelsLoading, setLevelsLoading] = useState(true)
  const [levelsError, setLevelsError] = useState('')
  const [recentIds, setRecentIds] = useState(readRecentIds)

  const loadLevels = useCallback((isCurrent = () => true) => getLevels()
    .then((next) => {
      if (isCurrent()) setLevelRecords(next.sort((a, b) => Number(a.order) - Number(b.order)))
    })
    .catch((error) => {
      if (isCurrent()) setLevelsError(error.message || 'Puzzle library could not load.')
    })
    .finally(() => {
      if (isCurrent()) setLevelsLoading(false)
    }), [])

  const refreshLevels = useCallback(async () => {
    setLevelsLoading(true)
    setLevelsError('')
    await loadLevels()
  }, [loadLevels])

  const refreshCompletions = useCallback(async () => {
    if (!currentUserId || currentUserIdRef.current !== currentUserId) return
    setCompletionSnapshot((current) => ({
      uid: currentUserId,
      records: current?.uid === currentUserId ? current.records : EMPTY_LIST,
      loading: true,
    }))
    try {
      const records = await getUserCompletions(currentUserId)
      setCompletionSnapshot((current) => current?.uid === currentUserId
        ? { uid: currentUserId, records, loading: false } : current)
    } finally {
      setCompletionSnapshot((current) => current?.uid === currentUserId && current.loading
        ? { ...current, loading: false } : current)
    }
  }, [currentUserId, currentUserIdRef])

  useEffect(() => {
    let active = true
    void loadLevels(() => active)
    return () => { active = false }
  }, [loadLevels])

  useEffect(() => {
    if (authLoading || !currentUserId) return undefined
    let active = true
    getUserCompletions(currentUserId)
      .catch(() => EMPTY_LIST)
      .then((records) => {
        if (!active) return
        setCompletionSnapshot({ uid: currentUserId, records, loading: false })
        onCompletionsLoaded(currentUserId)
      })
    return () => { active = false }
  }, [authLoading, currentUserId, onCompletionsLoaded])

  const soloCompletions = useMemo(() => completions.filter((item) => !isSharedCompletion(item)), [completions])
  const completedIds = useMemo(() => new Set(soloCompletions.map((item) => item.levelId)), [soloCompletions])
  const levels = useMemo(() => levelRecords.map((level) => ({
    ...level,
    isLocked: Boolean(level.isLocked || (level.requiredLevelId && !completedIds.has(level.requiredLevelId))),
    completed: completedIds.has(level.id),
  })), [levelRecords, completedIds])
  const recentLevels = useMemo(
    () => recentIds.map((id) => levels.find((level) => level.id === id)).filter(Boolean),
    [recentIds, levels],
  )

  const rememberLevel = useCallback((id) => {
    const next = [id, ...readRecentIds().filter((item) => item !== id)].slice(0, 6)
    try { localStorage.setItem(RECENT_LEVELS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
    setRecentIds(next)
    return next
  }, [])

  return {
    levelRecords,
    completions,
    completionsLoading,
    levelsLoading,
    levelsError,
    recentIds,
    levels,
    recentLevels,
    soloCompletions,
    rememberLevel,
    refreshLevels,
    refreshCompletions,
  }
}
