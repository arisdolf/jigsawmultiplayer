import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isSharedRoomId } from '../../features/rooms/services/roomService'
import { getRouteScreen, normalizeRoute, readInitialRoute, screenPath } from '../routes'

const ROOM_VISITS_KEY = 'jigsawmult-room-visits'
const ACTIVE_ROOM_KEY = 'jigsawmult-active-rooms' // new key: { [uid]: { [levelId]: roomCode } }

function screenTarget(next) {
  const url = new URL(window.location.href)
  url.searchParams.delete('page')
  if (next !== 'game') {
    url.searchParams.delete('room')
    url.searchParams.delete('shared')
    url.searchParams.delete('sharedLevel')
    url.searchParams.delete('table')
  }
  return `${screenPath(next)}${url.search}${url.hash}`
}

export function shouldOpenJoinedRoom({ activeUserId, joinedUserId, currentScreen, routeScreen, pending }) {
  return Boolean(joinedUserId && activeUserId === joinedUserId && (currentScreen === routeScreen || pending))
}

export function readActiveRoom(uid, levelId) {
  try { return JSON.parse(localStorage.getItem(ACTIVE_ROOM_KEY) || '{}')[uid]?.[levelId] || null } catch { return null }
}

function rememberActiveRoom(uid, levelId, code) {
  try {
    const all = JSON.parse(localStorage.getItem(ACTIVE_ROOM_KEY) || '{}')
    all[uid] = { ...(all[uid] || {}), [levelId]: code }
    localStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
}

export function forgetActiveRoom(uid, levelId) {
  try {
    const all = JSON.parse(localStorage.getItem(ACTIVE_ROOM_KEY) || '{}')
    if (all[uid]) delete all[uid][levelId]
    localStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
}

function storeVisit(uid, roomId) {
  try {
    const all = JSON.parse(localStorage.getItem(ROOM_VISITS_KEY) || '{}')
    const visits = new Set(all[uid] || [])
    visits.add(roomId)
    all[uid] = [...visits].slice(-100)
    localStorage.setItem(ROOM_VISITS_KEY, JSON.stringify(all))
    return all[uid].length
  } catch {
    return 1
  }
}

function readVisitCount(uid) {
  try {
    const all = JSON.parse(localStorage.getItem(ROOM_VISITS_KEY) || '{}')
    return (all[uid] || []).length
  } catch {
    return 0
  }
}

export function useRoomNavigation({
  routeHref,
  routerNavigate,
  screen,
  roomId,
  setRoomId,
  currentUser,
  authLoading,
  isAdmin,
  canTogether,
  leaveCurrentRoom,
  leaveRoomById,
  joinExistingRoom,
  activeRoomId,
  activeRoomCode,
  activeLevelId,
  activeRoomStatus,
  activeTableCode,
  inShared,
  tell,
  requestAccount,
}) {
  const [initialRoute] = useState(() => readInitialRoute(window.location.href))
  const [restoringSharedRoute, setRestoringSharedRoute] = useState(initialRoute.shared)
  const shouldRestoreRoomLink = useRef(initialRoute.shouldJoinRoom)
  const screenRef = useRef(screen)
  const currentUserIdRef = useRef(currentUser?.uid)
  const [visitSnapshot, setVisitSnapshot] = useState(null)
  const currentUserId = currentUser?.uid
  const visits = currentUserId && visitSnapshot?.uid === currentUserId ? visitSnapshot.count : 0
  const roomLinkJoinStarted = useRef(false)
  const pendingRoomLink = useRef(false)
  const roomLinkPrompted = useRef(false)

  useEffect(() => { screenRef.current = screen }, [screen])
  useLayoutEffect(() => { currentUserIdRef.current = currentUserId }, [currentUserId])

  const setRoomAddress = useCallback((code) => {
    const url = new URL(window.location.href)
    if (code) url.searchParams.set('room', code)
    else url.searchParams.delete('room')
    routerNavigate(`${url.pathname}${url.search}${url.hash}`, { replace: true })
  }, [routerNavigate])

  const setScreen = useCallback((next, options = {}) => {
    screenRef.current = next
    if (isSharedRoomId(roomId) && next !== 'together' && next !== 'game') {
      const leavingRoomId = roomId
      setRoomId((current) => current === leavingRoomId ? null : current)
      void leaveCurrentRoom().catch(() => { })
    }
    routerNavigate(screenTarget(next), options)
  }, [routerNavigate, roomId, setRoomId, leaveCurrentRoom])

  const navigate = useCallback((next) => setScreen(next), [setScreen])

  const openRoom = useCallback((room, user) => {
    setRoomId(room.id)
    setRoomAddress(room.meta?.roomCode)
    const uid = user?.uid || 'local'
    setVisitSnapshot({ uid, count: storeVisit(uid, room.id) })
    setScreen('game')
  }, [setRoomId, setRoomAddress, setScreen])

  const recordVisitsForUser = useCallback((uid) => {
    setVisitSnapshot({ uid, count: readVisitCount(uid) })
  }, [])

  useEffect(() => {
    if (!roomId || inShared || activeRoomId !== roomId || !currentUserId || !activeRoomCode || !activeLevelId) return
    if (activeRoomStatus === 'completed') forgetActiveRoom(currentUserId, activeLevelId)
    else rememberActiveRoom(currentUserId, activeLevelId, activeRoomCode)
  }, [roomId, inShared, activeRoomId, activeRoomCode, activeLevelId, activeRoomStatus, currentUserId])

  useEffect(() => {
    const canonical = normalizeRoute(routeHref)
    const url = new URL(`${canonical.pathname}${canonical.search}${canonical.hash}`, window.location.origin)
    if (screen !== 'game') url.searchParams.delete('room')
    else if (activeRoomCode) url.searchParams.set('room', activeRoomCode)
    if (screen === 'game' && inShared) {
      url.searchParams.set('shared', '1')
      if (activeLevelId) url.searchParams.set('sharedLevel', activeLevelId)
      if (activeTableCode) url.searchParams.set('table', activeTableCode)
    } else {
      url.searchParams.delete('shared')
      url.searchParams.delete('sharedLevel')
      url.searchParams.delete('table')
    }
    const target = `${url.pathname}${url.search}${url.hash}`
    if (target !== routeHref) routerNavigate(target, { replace: true })
  }, [routeHref, routerNavigate, screen, inShared, activeLevelId, activeRoomCode, activeTableCode])

  useEffect(() => {
    if (authLoading) return
    if ((screen === 'profile' && !currentUser) || (screen === 'admin' && !isAdmin)) {
      routerNavigate(screenTarget('home'), { replace: true })
      return
    }
    const roomRouteCanRestore = shouldRestoreRoomLink.current || (screen === 'game' && restoringSharedRoute)
    if (screen === 'game' && !roomId && !roomRouteCanRestore) routerNavigate(screenTarget('home'), { replace: true })
  }, [authLoading, currentUser, isAdmin, roomId, screen, routerNavigate, restoringSharedRoute])

  useEffect(() => {
    const route = initialRoute
    if (!shouldRestoreRoomLink.current || !route.roomCode || authLoading || roomId || roomLinkJoinStarted.current) return
    if (!canTogether) {
      pendingRoomLink.current = true
      roomLinkJoinStarted.current = false
      routerNavigate(screenTarget('home'))
      if (!roomLinkPrompted.current) {
        roomLinkPrompted.current = true
        requestAccount('Sign in with an account to join this room. Guests can still play solo.')
      }
      return
    }
    roomLinkJoinStarted.current = true
    async function restoreRoom() {
      try {
        const user = currentUser
        const room = await joinExistingRoom({ code: route.roomCode, user })
        const shouldOpen = shouldOpenJoinedRoom({
          activeUserId: currentUserIdRef.current,
          joinedUserId: user?.uid,
          currentScreen: screenRef.current,
          routeScreen: route.screen,
          pending: pendingRoomLink.current,
        })
        if (!shouldOpen) {
          void leaveRoomById(room.id, user).catch(() => { })
          shouldRestoreRoomLink.current = false
          pendingRoomLink.current = false
          if (currentUserIdRef.current !== user?.uid && screenRef.current === route.screen) {
            setRoomAddress(null)
            setScreen('home', { replace: true })
          }
          return
        }
        openRoom(room, user)
        if (route.screen === 'game') setScreen('game')
        shouldRestoreRoomLink.current = false
        pendingRoomLink.current = false
        roomLinkPrompted.current = false
      } catch (error) {
        if (screenRef.current !== route.screen && !pendingRoomLink.current) return
        tell(error.message || 'Could not reopen this puzzle.', 'error')
        setRoomAddress(null)
        setScreen('home', { replace: true })
        shouldRestoreRoomLink.current = false
        pendingRoomLink.current = false
      } finally {
        roomLinkJoinStarted.current = false
      }
    }
    void restoreRoom()
  }, [authLoading, currentUser, canTogether, roomId, initialRoute, joinExistingRoom, openRoom, setRoomAddress, setScreen, requestAccount, tell, routerNavigate, leaveRoomById])

  useEffect(() => {
    if (authLoading) return
    if (canTogether) {
      roomLinkPrompted.current = false
      return
    }
    const sharedGame = screen === 'game' && (inShared || restoringSharedRoute)
    if (screen === 'together' || sharedGame) {
      if (!roomLinkPrompted.current) {
        roomLinkPrompted.current = true
        requestAccount('Sign in with an account to play together. Guests can still play solo.')
      }
    } else {
      roomLinkPrompted.current = false
    }
  }, [authLoading, canTogether, screen, inShared, restoringSharedRoute, requestAccount])

  useEffect(() => {
    const handlePopState = () => {
      const nextScreen = getRouteScreen(`${window.location.pathname}${window.location.search}${window.location.hash}`)
      screenRef.current = nextScreen
      if (!isSharedRoomId(roomId) || nextScreen === 'together' || nextScreen === 'game') return
      const leavingRoomId = roomId
      setRoomId((current) => current === leavingRoomId ? null : current)
      void leaveRoomById(leavingRoomId, currentUser).catch(() => { })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [roomId, currentUser, setRoomId, leaveRoomById])

  return {
    initialRoute,
    restoringSharedRoute,
    setRestoringSharedRoute,
    screenRef,
    setScreen,
    navigate,
    setRoomAddress,
    openRoom,
    readActiveRoom,
    forgetActiveRoom,
    visits,
    recordVisitsForUser,
  }
}
