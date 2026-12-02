import { describe, expect, it } from 'vitest'
import { getRouteScreen, normalizeRoute, readInitialRoute, screenPath } from '../src/app/routes.js'

describe('route normalization', () => {
  it('maps legacy page queries to route paths and preserves invite parameters', () => {
    expect(normalizeRoute('/?page=game&room=ABC123&keep=1#board')).toEqual({
      pathname: '/game', search: '?room=ABC123&keep=1', hash: '#board',
    })
  })

  it('maps the legacy room page alias to game', () => {
    expect(normalizeRoute('/?page=room')).toEqual({ pathname: '/game', search: '', hash: '' })
  })

  it('uses a room invite when page is absent or invalid', () => {
    expect(getRouteScreen('/?room=ABC123')).toBe('game')
    expect(getRouteScreen('/?page=unknown&room=ABC123')).toBe('game')
    expect(normalizeRoute('/?room=ABC123')).toEqual({ pathname: '/game', search: '?room=ABC123', hash: '' })
  })

  it('keeps a valid legacy page ahead of an unrelated room parameter', () => {
    expect(getRouteScreen('/?page=levels&room=ABC123')).toBe('levels')
  })

  it('maps screens to stable route paths', () => {
    expect(screenPath('home')).toBe('/')
    expect(screenPath('together')).toBe('/together')
    expect(screenPath('terms')).toBe('/terms')
  })

  it('only auto-joins room links when the requested screen permits it', () => {
    expect(readInitialRoute('/?room=ABC123').shouldJoinRoom).toBe(true)
    expect(readInitialRoute('/?page=levels&room=ABC123').shouldJoinRoom).toBe(false)
    expect(readInitialRoute('/?page=room&room=ABC123').shouldJoinRoom).toBe(true)
    expect(readInitialRoute('/profile?room=ABC123').shouldJoinRoom).toBe(false)
    expect(readInitialRoute('/game?room=ABC123').shouldJoinRoom).toBe(true)
  })

  it('retains shared invite state and validates its table code', () => {
    expect(readInitialRoute('/game?shared=1&sharedLevel=level-2&table=abcd23')).toMatchObject({
      screen: 'game', shared: true, sharedLevelId: 'level-2', sharedCode: 'ABCD23',
    })
  })
})
