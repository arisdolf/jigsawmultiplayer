import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Navigate as RouterRedirect, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext } from 'react-router'
import { CircleHelp } from 'lucide-react'
import TopBar from '../shared/components/TopBar'
import PageLoadingSkeleton from '../shared/components/PageLoadingSkeleton'
import AudioPanel from '../shared/components/AudioPanel'
import AuthDialog from '../features/auth/components/AuthDialog'
import Toast from '../shared/components/Toast'
import LevelsPage from '../features/levels/pages/LevelsPage'
import HomePage from '../features/home/pages/HomePage'
import LegalPage from '../features/legal/pages/LegalPage'
import { useAuth } from '../features/auth/hooks/useAuth'
import { useAudio } from '../shared/hooks/useAudio'
import { useRoom } from '../features/rooms/hooks/useRoom'
import { useTheme } from '../shared/hooks/useTheme'
import { saveLevel } from '../features/levels/services/levelService'
import {
  canPlayMultiplayer,
  createNewTable,
  getUserTableCodes,
  isSharedRoomId,
  leaveRoom as leaveRoomById,
  normalizeTableCode,
  tableExists,
  deleteTable as deleteTableById,
} from '../features/rooms/services/roomService'
import { setMusicScene } from '../shared/services/audioManager'
import { trackEvent } from '../shared/services/analytics'
import { getRouteScreen, normalizeRoute } from './routes'
import { usePuzzleLibrary } from './hooks/usePuzzleLibrary'
import { useRoomNavigation } from './hooks/useRoomNavigation'
import { useSavedTables } from './hooks/useSavedTables'
import { getWorldBuilderLevels } from '../features/game/data/worldBuilderCatalog'

const GamePage = lazy(() => import('../features/game/pages/GamePage'))
const JoinRoom = lazy(() => import('../features/rooms/pages/JoinRoom'))
const AdminPage = lazy(() => import('../features/levels/pages/AdminPage'))
const ProfilePage = lazy(() => import('../features/profile/pages/ProfilePage'))
const TogetherPage = lazy(() => import('../features/rooms/pages/TogetherPage'))
const RacePage = lazy(() => import('../features/rooms/pages/RacePage'))
const ModesPage = lazy(() => import('../features/rooms/pages/ModesPage'))
const CirclePage = lazy(() => import('../features/game/pages/CirclePage'))
const TimeRushPage = lazy(() => import('../features/game/pages/TimeRushPage'))
const MemoryPage = lazy(() => import('../features/game/pages/MemoryPage'))
const EndlessPage = lazy(() => import('../features/game/pages/EndlessPage'))
const EndlessEditorPage = lazy(() => import('../features/game/pages/EndlessEditorPage'))
const ChaosPage = lazy(() => import('../features/game/pages/ChaosPage'))
const WorldBuilderPage = lazy(() => import('../features/game/pages/WorldBuilderPage'))
const DEFAULT_CIRCLE_SHAPE = { gridSize: 5, tabDepth: 9 }

function CanonicalRoute() {
  const location = useLocation()
  const canonical = normalizeRoute(`${location.pathname}${location.search}${location.hash}`)
  const target = `${canonical.pathname}${canonical.search}${canonical.hash}`
  const current = `${location.pathname}${location.search}${location.hash}`
  return target === current ? <Outlet /> : <RouterRedirect to={target} replace />
}

function AppRoutePage({ screen }) {
  const { auth, canTogether, gameReady, pages, requiresAccount } = useOutletContext()
  if (auth.loading && screen !== 'home' && screen !== 'levels') return <PageLoadingSkeleton screen={screen} />
  if (requiresAccount && !canTogether) return pages.home
  if (screen === 'game' && !gameReady) return <PageLoadingSkeleton screen={screen} />
  return pages[screen]
}

function AppShell() {
  const location = useLocation()
  const routerNavigate = useNavigate()
  const routeHref = `${location.pathname}${location.search}${location.hash}`
  const screen = getRouteScreen(routeHref)
  const auth = useAuth()
  const { user: currentUser, guest, signOut, deleteAccount } = auth
  const currentUserId = currentUser?.uid
  const currentUserIdRef = useRef(currentUserId)
  useEffect(() => { currentUserIdRef.current = currentUserId }, [currentUserId])
  const canTogether = canPlayMultiplayer(currentUser)
  const [authMode, setAuthMode] = useState('guest')
  const [toast, setToast] = useState(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [audioOpen, setAudioOpen] = useState(false)
  const [joiningRoom, setJoiningRoom] = useState(false)
  const [circleShapeOptions, setCircleShapeOptions] = useState(DEFAULT_CIRCLE_SHAPE)
  const toastTimer = useRef(null)
  const tell = useCallback((message, type = 'info') => {
    setToast({ message, type })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 4200)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])
  const requestAccount = useCallback((message = 'Sign in with an account to play together. Guests can still play solo.') => {
    tell(message, 'info')
    setAuthMode('login')
    setAuthOpen(true)
  }, [tell])
  const audio = useAudio()
  const { themePreference, setThemePreference } = useTheme()
  const [roomId, setRoomId] = useState(null)
  const roomControl = useRoom(roomId, auth.user)
  const {
    room: activeRoom,
    leave: leaveCurrentRoom,
    join: joinExistingRoom,
    create: createNewRoom,
    enterShared: enterSharedRoom,
    controlStatus: setRoomStatus,
    reset: resetRoom,
  } = roomControl
  const activeRoomId = activeRoom.id
  const activeRoomCode = activeRoom.meta?.roomCode
  const activeLevelId = activeRoom.meta?.levelId
  const activeRoomStatus = activeRoom.meta?.status
  const activeTableCode = activeRoom.meta?.tableCode
  const hasRoomMeta = Boolean(activeRoom.meta)
  const gameStatus = activeRoom.game.status
  const gameLevelId = activeRoom.game.levelId
  const inShared = isSharedRoomId(roomId)
  const enteringTogether = useRef(false)
  const retrySharedOpen = useRef(false)
  const [sharedOpenAttempt, setSharedOpenAttempt] = useState(0)
  const autoStarted = useRef(null)
  useEffect(() => { setMusicScene(screen === 'game'); trackEvent('screen_view', { screen }) }, [screen])
  const navigation = useRoomNavigation({
    routeHref,
    routerNavigate,
    screen,
    roomId,
    setRoomId,
    currentUser,
    authLoading: auth.loading,
    isAdmin: auth.isAdmin,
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
  })
  const {
    initialRoute,
    restoringSharedRoute,
    setRestoringSharedRoute,
    screenRef,
    setScreen,
    navigate,
    setRoomAddress,
    openRoom,
    readActiveRoom: readSavedActiveRoom,
    forgetActiveRoom: forgetSavedActiveRoom,
    visits,
    recordVisitsForUser,
  } = navigation
  const {
    tableCode,
    ownedTableCode,
    tableCodes,
    tableCodeState,
    tableCodeError,
    setTableCode,
    setTableCodes,
    retryTableSetup,
  } = useSavedTables({ canTogether, currentUser, currentUserId, currentUserIdRef })
  const {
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
  } = usePuzzleLibrary({
    currentUserId,
    currentUserIdRef,
    authLoading: auth.loading,
    onCompletionsLoaded: recordVisitsForUser,
  })
  const worldBuilderLevels = getWorldBuilderLevels()
  const circlePieceCount = circleShapeOptions.gridSize ** 2
  const circleLevels = levels.map((level, order) => ({ ...level, id: `circle-${level.id}`, source: 'circle', boardShape: 'circle', shapeOptions: circleShapeOptions, order, pieceCount: circlePieceCount }))
  const gameLevelRecords = [...levelRecords, ...worldBuilderLevels, ...circleLevels]
  const selectedLevel = gameLevelRecords.find((level) => level.id === activeLevelId)
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const ensureUser = useCallback(async () => {
    if (currentUser) return currentUser
    return guest('Puzzle Pal')
  }, [currentUser, guest])

  const shareRoom = useCallback(async () => {
    if (!canTogether) {
      requestAccount()
      return false
    }
    const meta = activeRoom.meta
    if (!inShared && meta?.multiplayerEnabled === false) {
      tell('This is a solo save. Sign in before creating a multiplayer room.', 'error')
      return false
    }
    const code = inShared ? normalizeTableCode(meta?.tableCode || tableCode) : meta?.roomCode
    if (!code) throw new Error('Room code is still loading.')
    const url = new URL(window.location.href)
    if (inShared) {
      url.searchParams.delete('room')
      url.searchParams.set('page', 'game')
      url.searchParams.set('shared', '1')
      url.searchParams.set('sharedLevel', meta.levelId)
      url.searchParams.set('table', code)
    } else {
      url.searchParams.delete('shared')
      url.searchParams.delete('sharedLevel')
      url.searchParams.delete('table')
      url.searchParams.set('room', code)
    }
    const shareData = { title: 'Join my JigsawMult puzzle', text: `Come solve a puzzle with me. Room code: ${code}`, url: url.toString() }
    try {
      if (navigator.share) await navigator.share(shareData)
      else await navigator.clipboard.writeText(url.toString())
      tell(navigator.share ? 'Invite ready to share.' : 'Invite link copied.', 'success')
      return true
    } catch (error) {
      if (error.name !== 'AbortError') tell('Could not share the link. Room code is ' + code + '.', 'error')
      return false
    }
  }, [canTogether, inShared, activeRoom.meta, tableCode, tell, requestAccount])

  const joinRoomFromHome = useCallback(async (code) => {
    if (!canTogether) {
      requestAccount('Sign in with an account to join this room. Guests can still play solo.')
      return
    }
    if (joiningRoom) return
    setJoiningRoom(true)
    trackEvent('room_join_attempted', { source: 'home' })
    try {
      const user = auth.user
      if (roomId) {
        await leaveCurrentRoom()
        setRoomId(null)
        setRoomAddress(null)
      }
      const room = await joinExistingRoom({ code, user })
      trackEvent('room_join_succeeded', { level_id: room.meta?.levelId })
      openRoom(room, user)
    } catch (error) {
      trackEvent('room_join_failed', { reason: error?.message || 'unknown' })
      tell(error.message || 'Could not join this room.', 'error')
    } finally {
      setJoiningRoom(false)
    }
  }, [canTogether, joiningRoom, requestAccount, auth.user, roomId, leaveCurrentRoom, joinExistingRoom, setRoomAddress, openRoom, tell])

  const openSharedTable = useCallback(async (requestedCode, { activateLevel = false, preferLevel = false } = {}) => {
    const code = normalizeTableCode(requestedCode || initialRoute.sharedCode || tableCode)
    if (!code) return
    if (enteringTogether.current) {
      if (requestedCode) throw new Error('A table is still opening. Try again in a moment.')
      if (screenRef.current === 'together' || (screenRef.current === 'game' && restoringSharedRoute)) {
        retrySharedOpen.current = true
      }
      return
    }

    enteringTogether.current = true
    let openedCurrentRoom = false
    return ensureUser().then(async (user) => {
      const restoredLevel = screenRef.current === 'game' && restoringSharedRoute
        ? levelRecords.find((item) => item.id === initialRoute.sharedLevelId)
        : null
      const first = restoredLevel || levelRecords.find((item) => item.isActive) || levelRecords[0]
      if (!first) {
        tell('No puzzle is ready yet.', 'error')
        setScreen('home')
        return
      }
      const previousRoomId = roomId
      const room = await enterSharedRoom({
        user,
        displayName: user.displayName,
        levelId: first.id,
        code,
        activateLevel,
        preferLevel: preferLevel || Boolean(restoredLevel),
      })
      if (screenRef.current !== 'together' && screenRef.current !== 'game') {
        try { await leaveRoomById(room.id, user) } catch { /* clean up a late join after navigation */ }
        return
      }
      if (previousRoomId && previousRoomId !== room.id) {
        try {
          await leaveCurrentRoom()
        } catch (error) {
          try { await leaveRoomById(room.id, user) } catch { /* clean up the new seat if the old one could not be left */ }
          throw error
        }
      }
      if (screenRef.current !== 'together' && screenRef.current !== 'game') {
        try { await leaveRoomById(room.id, user) } catch { /* clean up a late join after navigation */ }
        return
      }
      setRoomId(room.id)
      openedCurrentRoom = true
      setRoomAddress(null)
      setTableCode(code)
      setRestoringSharedRoute(false)
      getUserTableCodes(user).then(setTableCodes).catch(() => { })
    }).catch((error) => {
      if (requestedCode) throw error
      tell(error.message || 'Could not open the shared table.', 'error')
    }).finally(() => {
      enteringTogether.current = false
      const shouldRetryOpen = retrySharedOpen.current
      retrySharedOpen.current = false
      if (shouldRetryOpen && !openedCurrentRoom
        && (screenRef.current === 'together' || (screenRef.current === 'game' && restoringSharedRoute))) {
        setSharedOpenAttempt((attempt) => attempt + 1)
      }
    })
  }, [initialRoute, restoringSharedRoute, levelRecords, tableCode, ensureUser, roomId, enterSharedRoom, leaveCurrentRoom, setRoomAddress, setTableCode, setTableCodes, setScreen, setRestoringSharedRoute, screenRef, tell])

  const enterTogether = useCallback(async (requestedCode, options) => {
    if (!canTogether) {
      requestAccount()
      return
    }
    return openSharedTable(requestedCode, options)
  }, [canTogether, openSharedTable, requestAccount])

  const joinTable = useCallback(async (raw) => {
    if (!canTogether) {
      requestAccount()
      throw new Error('Sign in with an account to join a table.')
    }
    const code = normalizeTableCode(raw)
    if (!code) throw new Error('Enter a valid 6-character table code.')
    if (!(await tableExists(code))) throw new Error('No table has that code.')
    await enterTogether(code)
  }, [canTogether, requestAccount, enterTogether])

    const createTable = useCallback(async () => {
    if (!canTogether) {
      requestAccount()
      throw new Error('Sign in with an account to create a table.')
    }
    const code = await createNewTable(auth.user)
    setTableCodes(await getUserTableCodes(auth.user))
    return code
  }, [canTogether, auth.user, requestAccount, setTableCodes])


  const deleteTable = useCallback(async (code) => {
  const normalized = normalizeTableCode(code)
  if (!normalized) throw new Error('Invalid table code.')
  if (normalized === tableCode && roomId) {
    // leave first so the heartbeat can't recreate the deleted room
    try { await leaveCurrentRoom() } catch { /* ignore */ }
    setRoomId(null)
  }
  await deleteTableById(auth.user, normalized, levelRecords.map((level) => level.id))
  if (normalized === tableCode) setTableCode('')
  retryTableSetup()
}, [auth.user, levelRecords, tableCode, roomId, leaveCurrentRoom, setTableCode, retryTableSetup])


   const startSharedPuzzle = useCallback(async (levelId, codeOverride) => {
    if (!canTogether) throw new Error('Sign in with an account to play together.')
    const code = normalizeTableCode(codeOverride) || tableCode
    const isCurrentPuzzle = isSharedRoomId(roomId) && activeLevelId === levelId
    const level = levelRecords.find((item) => item.id === levelId && (item.isActive || isCurrentPuzzle))
    if (!level) throw new Error('That puzzle is no longer available.')
    const user = await ensureUser()
    const previousRoomId = roomId
    const room = await enterSharedRoom({ user, displayName: user.displayName, levelId: level.id, code, activateLevel: true })
    if (previousRoomId && previousRoomId !== room.id) {
      try {
        await leaveCurrentRoom()
      } catch (error) {
        try { await leaveRoomById(room.id, user) } catch { /* remove the new seat if the old one could not be left */ }
        throw error
      }
    }
    setRoomId(room.id)
    setTableCode(code)
    setRoomAddress(null)
    setScreen('game')
    getUserTableCodes(user).then(setTableCodes).catch(() => { })
  }, [canTogether, levelRecords, ensureUser, tableCode, roomId, activeLevelId, enterSharedRoom, leaveCurrentRoom, setRoomAddress, setTableCode, setTableCodes, setScreen])


  const handleSignOut = useCallback(async () => {
    if (roomId) { try { await leaveCurrentRoom() } catch { /* ignore */ } setRoomId(null) }
    await signOut()
  }, [roomId, leaveCurrentRoom, signOut])

  const handleDeleteAccount = useCallback(async (options) => {
    await deleteAccount(options)
    setRoomId(null)
        setScreen('home', { replace: true })
    tell('Account deleted.', 'success')
  }, [deleteAccount, setScreen, tell])

  useEffect(() => {
    const openingTable = screen === 'together' || (screen === 'game' && restoringSharedRoute)
    if (!openingTable || inShared || levelsLoading || auth.loading || !canTogether) return
    void openSharedTable()
  }, [screen, inShared, restoringSharedRoute, levelsLoading, auth.loading, canTogether, openSharedTable, sharedOpenAttempt])

  // Pause solo/private rooms when navigating away from the game screen.
  useEffect(() => {
    if (inShared || screen === 'game' || !roomId || activeRoomId !== roomId) return
    if (gameStatus === 'playing') {
      setRoomStatus('paused').catch(() => { })
    }
  }, [inShared, screen, roomId, activeRoomId, gameStatus, setRoomStatus])

  // Start solo rooms after their subscription attaches.
  useEffect(() => {
    if (screen !== 'game' || !roomId || inShared || activeRoomId !== roomId || !hasRoomMeta || !gameLevelId) return
    if (['playing', 'paused', 'completed'].includes(gameStatus) || autoStarted.current === roomId) return
    autoStarted.current = roomId
    setRoomStatus('playing').catch(() => { })
  }, [screen, roomId, inShared, activeRoomId, hasRoomMeta, gameLevelId, gameStatus, setRoomStatus])


  const createRoom = useCallback(async (level = levels.find((item) => item.isActive && !item.isLocked)) => {
    if (!level) { tell('No open puzzle is ready yet.', 'error'); return }
    try {
      const user = await ensureUser()
      if (roomId) { try { await leaveCurrentRoom() } catch { /* ignore */ } }
      const room = await createNewRoom({ user, displayName: user.displayName, levelId: level.id })
      trackEvent('play_level_started', { level_id: level.id, piece_count: level.pieceCount })
      openRoom(room, user)
    } catch (error) {
      tell(error.message || 'Could not make this room.', 'error')
    }
  }, [levels, ensureUser, roomId, leaveCurrentRoom, createNewRoom, openRoom, tell])

  const resumeRoom = useCallback(async (level) => {
    const user = auth.user
    const code = user ? readSavedActiveRoom(user.uid, level.id) : null
    if (!code) return false
    if (roomId && !isSharedRoomId(roomId) && activeRoomCode === code && activeLevelId === level.id) {
      setScreen('game')
      return true
    }
    try {
      if (roomId) { try { await leaveCurrentRoom() } catch { /* ignore */ } }
      const room = await joinExistingRoom({ code, user, resumeOwned: true })
      if (room.meta?.levelId !== level.id || room.meta?.status === 'completed') {
        // that room moved on to another puzzle or finished
        forgetSavedActiveRoom(user.uid, level.id)
        try { await leaveRoomById(room.id, user) } catch { /* ignore */ }
        return false
      }
      openRoom(room, user)
      return true
    } catch (error) {
      if (/no (local )?room|no longer available|signed-in account|private solo save|permission_denied/i.test(error?.message || '')) {
        forgetSavedActiveRoom(user.uid, level.id) // room is gone or no longer accessible
        return false
      }
      // temporary problem: keep the saved room instead of replacing it with an empty one
      tell(error?.message || 'Could not reopen your saved puzzle. Please try again.', 'error')
      return true
    }
  }, [auth.user, roomId, activeRoomCode, activeLevelId, leaveCurrentRoom, joinExistingRoom, setScreen, openRoom, readSavedActiveRoom, forgetSavedActiveRoom, tell])

  const playLevel = useCallback(async (level) => {
    if (level.isLocked) { tell('Finish its required level to open this puzzle.', 'info'); return }
    rememberLevel(level.id)
    if (await resumeRoom(level)) return
    void createRoom(level)
  }, [createRoom, resumeRoom, rememberLevel, tell])

  const playCircleLevel = useCallback((level, pieceCount, shapeOptions) => {
    setCircleShapeOptions(shapeOptions)
    void playLevel({ ...level, id: `circle-${level.id}`, source: 'circle', boardShape: 'circle', shapeOptions, pieceCount })
  }, [playLevel])

  const leaveRoom = useCallback(async () => {
    try {
      await leaveCurrentRoom()
      setRoomId(null)
      setRoomAddress(null)
      setScreen('home')
    } catch (error) {
      tell(error.message || 'Could not leave room.', 'error')
    }
  }, [leaveCurrentRoom, setRoomAddress, setScreen, tell])

  const nextLevel = useCallback(async () => {
    const usable = (item) => item.isActive && (inShared || !item.isLocked)
    const track = selectedLevel?.source === 'worldBuilder' ? worldBuilderLevels : selectedLevel?.source === 'circle' ? circleLevels : levels
    const index = track.findIndex((item) => item.id === selectedLevel?.id)
    const next = track.slice(index + 1).find(usable) || (inShared ? track.find(usable) : null)
    if (!next) { setScreen(inShared ? 'together' : selectedLevel?.source === 'worldBuilder' ? 'worldBuilder' : selectedLevel?.source === 'circle' ? 'circle' : 'levels'); tell('You reached the end of this puzzle path.', 'success'); return }
    try {
      if (inShared) {
        await startSharedPuzzle(next.id)
        tell(`${next.title} is ready at the table.`, 'success')
        return
      }
      if (!inShared) autoStarted.current = null
      await resetRoom(next.id)
      rememberLevel(next.id)
      setScreen('game')
      tell(`${next.title} is ready at the table.`, 'success')
    } catch (error) {
      tell(error.message || 'Could not open the next level.', 'error')
    }
  }, [levels, worldBuilderLevels, circleLevels, inShared, selectedLevel, resetRoom, startSharedPuzzle, rememberLevel, setScreen, tell])


  const saveAdminLevel = async (level) => {
    await saveLevel(level, auth.isAdmin)
    await refreshLevels()
  }
  const libraryLoading = levelsLoading || (Boolean(auth.user) && completionsLoading)
  const homePage = <HomePage levels={levels} loading={libraryLoading} error={levelsError} recentLevels={recentLevels} recentLevelCount={recentIds.length} authLoading={auth.loading} onPlay={playLevel} onJoinRoom={() => setScreen('join')} onModes={() => navigate('modes')} onTogether={() => navigate('together')} onBrowse={() => setScreen('levels')} onRetry={refreshLevels} />
  const levelsPage = <LevelsPage  levels={levels} loading={libraryLoading} error={levelsError} completions={soloCompletions} onPlay={playLevel} onRetry={refreshLevels} onBack={() => setScreen('home')} interactionDisabled={auth.loading} />
  const pages = {
    home: homePage,
    levels: levelsPage,
    game: <GamePage shared={inShared} roomControl={roomControl} level={selectedLevel} user={auth.user} audio={audio} onLeave={leaveRoom} onReturnFromGame={() => setScreen(inShared ? 'together' : 'home')} onShare={shareRoom} onNextLevel={nextLevel} onCompletionSaved={refreshCompletions} />,
    join: <JoinRoom onJoin={joinRoomFromHome} onCreate={createRoom} busy={auth.loading || joiningRoom} />,
    race: <RacePage user={auth.user} levels={levels} onBack={() => navigate('home')} onSignIn={() => requestAccount('Sign in to race a friend.')} />,
    modes: <ModesPage onBack={() => navigate('home')} onRace={() => navigate('race')} onCircle={() => navigate('circle')} onTimeRush={() => navigate('timeRush')} onMemory={() => navigate('memory')} onEndless={() => navigate('endless')} onChaos={() => navigate('chaos')} onWorldBuilder={() => navigate('worldBuilder')} />,
    worldBuilder: <WorldBuilderPage levels={worldBuilderLevels} completions={soloCompletions} onBack={() => navigate('modes')} onLibrary={() => setScreen('home')} onPlay={playLevel} />,
    chaos: <ChaosPage levels={levels} user={auth.user} onBack={() => navigate('modes')} />,
    endless: <EndlessPage levels={levels} user={auth.user} isAdmin={auth.isAdmin} onBack={() => navigate('modes')} onEdit={() => navigate('endlessEditor')} />,
    endlessEditor: <EndlessEditorPage levels={levels} user={auth.user} isAdmin={auth.isAdmin} onBack={() => navigate('endless')} />,
    memory: <MemoryPage levels={levels} user={auth.user} onBack={() => navigate('modes')} />,
    timeRush: <TimeRushPage levels={levels} user={auth.user} onBack={() => navigate('modes')} />,
    circle: <CirclePage levels={levels} onBack={() => navigate('modes')} onPlay={playCircleLevel} />,
    together: <TogetherPage
      roomControl={roomControl}
      levels={levelRecords}
      user={auth.user}
      onPlay={() => setScreen('game')}
      onStartPuzzle={startSharedPuzzle}
      tableCode={tableCode}
      ownedTableCode={ownedTableCode}
      tableCodes={tableCodes}
      tableCodeState={tableCodeState}
      tableCodeError={tableCodeError}
      onRetryTableSetup={retryTableSetup}
      onSelectTable={enterTogether}
      onJoinTable={joinTable}
      onCreateTable={createTable}
      onDeleteTable={deleteTable}
    />,
    admin: <AdminPage levels={levelRecords} loading={levelsLoading} isAdmin={auth.isAdmin} firebaseReady={auth.firebaseReady} onSave={saveAdminLevel} onReload={refreshLevels} />,
    profile: auth.user ? <ProfilePage onSignOut={handleSignOut} onDeleteAccount={handleDeleteAccount} onNavigate={navigate} user={auth.user} completions={completions} completionsLoading={completionsLoading} roomsVisited={visits} levels={levels} onBack={() => setScreen('home')} onRename={auth.rename} isAdmin={auth.isAdmin} onAdmin={() => setScreen('admin')} /> : homePage,
    privacy: <LegalPage page="privacy" onBack={() => navigate('home')} />,
    terms: <LegalPage page="terms" onBack={() => navigate('home')} />,
  }
  const gameReady = Boolean(roomId && selectedLevel)
  const requiresAccount = screen === 'together' || (screen === 'game' && (inShared || restoringSharedRoute))

  return <div className={`app-shell ${screen === 'game' ? 'is-game' : ''}`}>
    <TopBar screen={screen} onNavigate={navigate} user={auth.user} authLoading={auth.loading} isAdmin={auth.isAdmin} onSignIn={() => setAuthOpen(true)} onSignOut={handleSignOut} onProfile={() => auth.user ? setScreen('profile') : setAuthOpen(true)} audio={audio} backLabel={inShared ? 'Back to our table' : 'Back to puzzle shelf'} onBack={() => setScreen(inShared ? 'together' : 'levels')} onAudioSettings={() => setAudioOpen(true)} />
    <Suspense fallback={<PageLoadingSkeleton screen={screen} />}>
      <Outlet context={{ auth, canTogether, gameReady, pages, requiresAccount }} />
    </Suspense>
    <div className="app-footnote"><CircleHelp size={13} /> Cozy games work best with friends. Keep your room code close. <a href="/privacy" onClick={(event) => { event.preventDefault(); navigate('privacy') }}>Privacy</a> · <a href="/terms" onClick={(event) => { event.preventDefault(); navigate('terms') }}>Terms</a></div>
    <AuthDialog open={authOpen} initialMode={authMode} onNavigate={(next) => { setAuthOpen(false); navigate(next) }} onClose={() => setAuthOpen(false)} auth={auth} onAuthenticated={() => { setAuthOpen(false); tell('Welcome to the puzzle table.', 'success') }} />
    <AudioPanel open={audioOpen} onClose={() => setAudioOpen(false)} audio={audio} themePreference={themePreference} setThemePreference={setThemePreference} />
    <Toast toast={toast} onClose={() => setToast(null)} />
  </div>
}

export default function App() {
  return (
    <Routes>
      <Route element={<CanonicalRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<AppRoutePage screen="home" />} />
          <Route path="levels" element={<AppRoutePage screen="levels" />} />
          <Route path="game" element={<AppRoutePage screen="game" />} />
          <Route path="together" element={<AppRoutePage screen="together" />} />
          <Route path="race" element={<AppRoutePage screen="race" />} />
          <Route path="modes" element={<AppRoutePage screen="modes" />} />
          <Route path="circle" element={<AppRoutePage screen="circle" />} />
          <Route path="time-rush" element={<AppRoutePage screen="timeRush" />} />
          <Route path="memory" element={<AppRoutePage screen="memory" />} />
          <Route path="endless" element={<AppRoutePage screen="endless" />} />
          <Route path="endless/editor" element={<AppRoutePage screen="endlessEditor" />} />
          <Route path="chaos" element={<AppRoutePage screen="chaos" />} />
          <Route path="world-builder" element={<AppRoutePage screen="worldBuilder" />} />
          <Route path="join" element={<AppRoutePage screen="join" />} />
          <Route path="admin" element={<AppRoutePage screen="admin" />} />
          <Route path="profile" element={<AppRoutePage screen="profile" />} />
          <Route path="privacy" element={<AppRoutePage screen="privacy" />} />
          <Route path="terms" element={<AppRoutePage screen="terms" />} />
        </Route>
        <Route path="*" element={<RouterRedirect to="/" replace />} />
      </Route>
    </Routes>
  )
}
