export const STALE_MS = 60000
export const LOCAL_ROOMS_KEY = 'jigsawmult-demo-rooms'
export const SHARED_ROOM_ID = import.meta.env.VITE_SHARED_ROOM_ID || 'our-table'
export const SHARED_MAX_PLAYERS = 2
export const SHARED_HISTORY_KEY = 'jigsawmult-demo-shared-history'
export const TABLES_KEY = 'jigsawmult-demo-tables'

export const localActiveLevelKey = (code) => `jigsawmult-active-table-level:${code}`
export const accountTableKey = (uid) => `jigsawmult-table-code:${uid}`
export const accountTableListKey = (uid) => `jigsawmult-joined-tables:${uid}`
export const sharedBase = (code) => `${SHARED_ROOM_ID}-${String(code).toUpperCase()}`
export const sharedTableOf = (roomId) => String(roomId).split('-p-')[0]

export function localRoomId() {
  return `local-${crypto.randomUUID()}`
}

export function makePlayer(user, displayName) {
  return {
    uid: user.uid,
    displayName: displayName || user.displayName || 'Puzzle Pal',
    photoURL: user.photoURL || null,
    joinedAt: Date.now(),
    lastSeenAt: Date.now(),
    color: ['#527FA8', '#D96868', '#8E9F83', '#C69C73'][Math.floor(Math.random() * 4)],
  }
}

export function canManageRoom(room, user) {
  return Boolean(room && user?.uid && (room.meta?.hostId === user.uid
    || (room.meta?.permanent === true && room.players?.[user.uid])))
}
