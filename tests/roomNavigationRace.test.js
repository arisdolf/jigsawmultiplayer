import { describe, expect, it } from 'vitest'
import { shouldOpenJoinedRoom } from '../src/app/hooks/useRoomNavigation.js'

describe('room invite join race', () => {
  it('opens for the same user while still on the invited route', () => {
    expect(shouldOpenJoinedRoom({
      activeUserId: 'user-1', joinedUserId: 'user-1', currentScreen: 'game', routeScreen: 'game', pending: false,
    })).toBe(true)
  })

  it('resumes a pending invite after sign-in', () => {
    expect(shouldOpenJoinedRoom({
      activeUserId: 'user-1', joinedUserId: 'user-1', currentScreen: 'home', routeScreen: 'game', pending: true,
    })).toBe(true)
  })

  it('preserves pending invite intent after navigation while sign-in is pending', () => {
    expect(shouldOpenJoinedRoom({
      activeUserId: 'user-1', joinedUserId: 'user-1', currentScreen: 'levels', routeScreen: 'game', pending: true,
    })).toBe(true)
  })

  it('rejects a room joined for a user who is no longer signed in', () => {
    expect(shouldOpenJoinedRoom({
      activeUserId: 'user-2', joinedUserId: 'user-1', currentScreen: 'game', routeScreen: 'game', pending: false,
    })).toBe(false)
  })

  it('rejects a late join after navigation leaves the invite route', () => {
    expect(shouldOpenJoinedRoom({
      activeUserId: 'user-1', joinedUserId: 'user-1', currentScreen: 'levels', routeScreen: 'game', pending: false,
    })).toBe(false)
  })
})
