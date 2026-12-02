import { useCallback, useEffect, useState } from 'react'
import { getUserTableCode, getUserTableCodes } from '../../features/rooms/services/roomService'

const EMPTY_LIST = []

export function useSavedTables({ canTogether, currentUser, currentUserId, currentUserIdRef }) {
  const [tableSelection, setTableSelection] = useState(null)
  const [tableSetup, setTableSetup] = useState(null)
  const [tableLoadAttempt, setTableLoadAttempt] = useState(0)
  const currentTableSetup = canTogether && tableSetup?.uid === currentUserId ? tableSetup : null
  const tableCode = canTogether && tableSelection?.uid === currentUserId ? tableSelection.code : ''
  const ownedTableCode = currentTableSetup?.ownedCode || ''
  const tableCodes = currentTableSetup?.codes || EMPTY_LIST
  const tableCodeState = !canTogether ? 'idle'
    : currentTableSetup?.attempt === tableLoadAttempt ? currentTableSetup.status : 'loading'
  const tableCodeError = tableCodeState === 'error' ? currentTableSetup.error : ''

  const setTableCode = useCallback((code) => {
    if (currentUserIdRef.current !== currentUserId) return
    setTableSelection({ uid: currentUserId, code })
  }, [currentUserId, currentUserIdRef])

  const setTableCodes = useCallback((codes) => {
    if (currentUserIdRef.current !== currentUserId) return
    setTableSetup((current) => ({
      ...(current?.uid === currentUserId ? current : null),
      uid: currentUserId,
      codes,
    }))
  }, [currentUserId, currentUserIdRef])

  const retryTableSetup = useCallback(() => setTableLoadAttempt((attempt) => attempt + 1), [])

  useEffect(() => {
    if (!canTogether) return undefined
    let active = true
    ;(async () => {
      const ownedCode = await getUserTableCode(currentUser)
      const savedCodes = await getUserTableCodes(currentUser)
      if (!active) return
      setTableSetup({ uid: currentUserId, attempt: tableLoadAttempt, status: 'ready', ownedCode, codes: savedCodes })
      setTableSelection((current) => ({
        uid: currentUserId,
        code: current?.uid === currentUserId && savedCodes.includes(current.code) ? current.code : ownedCode,
      }))
    })().catch((error) => {
      if (!active) return
      setTableSetup((current) => ({
        ...(current?.uid === currentUserId ? current : null),
        uid: currentUserId,
        attempt: tableLoadAttempt,
        status: 'error',
        error: error.message || 'Could not load your table code.',
      }))
    })
    return () => { active = false }
  }, [canTogether, currentUser, currentUserId, tableLoadAttempt])

  return {
    tableCode,
    ownedTableCode,
    tableCodes,
    tableCodeState,
    tableCodeError,
    setTableCode,
    setTableCodes,
    retryTableSetup,
  }
}
