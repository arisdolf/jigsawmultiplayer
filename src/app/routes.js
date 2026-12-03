import { normalizeTableCode } from '../features/rooms/utils/sharedTable'

export const SCREEN_PATHS = Object.freeze({
  home: '/',
  levels: '/levels',
  race: '/race',
  modes: '/modes',
  circle: '/circle',
  timeRush: '/time-rush',
  memory: '/memory',
  endless: '/endless',
  endlessEditor: '/endless/editor',
  chaos: '/chaos',
  worldBuilder: '/world-builder',
  game: '/game',
  together: '/together',
  join: '/join',
  admin: '/admin',
  profile: '/profile',
  privacy: '/privacy',
  terms: '/terms',
})

const PATH_SCREENS = new Map(Object.entries(SCREEN_PATHS).map(([screen, path]) => [path, screen]))
const LEGACY_PAGES = new Set([...Object.keys(SCREEN_PATHS), 'room'])

export function screenPath(screen) {
  return SCREEN_PATHS[screen] || SCREEN_PATHS.home
}

export function normalizeRoute(href) {
  const url = new URL(href, 'http://localhost')
  const page = url.searchParams.get('page')

  if (url.pathname === '/' && LEGACY_PAGES.has(page)) {
    url.pathname = screenPath(page === 'room' ? 'game' : page)
  } else if (url.pathname === '/' && url.searchParams.has('room') && url.searchParams.get('shared') !== '1') {
    url.pathname = SCREEN_PATHS.game
  } else if (url.pathname !== '/' && !PATH_SCREENS.has(url.pathname)) {
    url.pathname = SCREEN_PATHS.home
  }

  url.searchParams.delete('page')
  return { pathname: url.pathname, search: url.search, hash: url.hash }
}

export function getRouteScreen(href) {
  const url = new URL(href, 'http://localhost')
  const pathScreen = PATH_SCREENS.get(url.pathname)
  if (pathScreen && pathScreen !== 'home') return pathScreen

  const page = url.searchParams.get('page')
  const requestedScreen = page === 'room' ? 'game' : page
  if (LEGACY_PAGES.has(page)) return requestedScreen
  if (url.searchParams.has('room')) return 'game'
  return 'home'
}

export function readInitialRoute(href) {
  const url = new URL(href, 'http://localhost')
  const requestedPage = url.searchParams.get('page')
  const requestedScreen = requestedPage === 'room' ? 'game' : requestedPage
  const roomCode = url.searchParams.get('room')
  const shared = url.searchParams.get('shared') === '1'
  const sharedLevelId = url.searchParams.get('sharedLevel')
  const sharedCode = normalizeTableCode(url.searchParams.get('table'))
  const hasValidScreen = LEGACY_PAGES.has(requestedPage)
    || (url.pathname !== '/' && PATH_SCREENS.has(url.pathname))
  const screen = url.pathname !== '/' && PATH_SCREENS.has(url.pathname)
    ? PATH_SCREENS.get(url.pathname)
    : hasValidScreen ? requestedScreen : roomCode ? 'game' : 'home'

  return {
    screen,
    roomCode,
    shared,
    sharedLevelId,
    sharedCode,
    shouldJoinRoom: Boolean(roomCode) && !shared && (!hasValidScreen || screen === 'game'),
  }
}

