import { persistence } from '../../../shared/services/persistenceAdapter'
import { LOCAL_ROOMS_KEY } from './roomServiceShared'

const localCache = new Map()
const channels = new Map()
const localSubscribers = new Map()

function loadLocalRooms() {
  if (localCache.size) return localCache
  try {
    const saved = JSON.parse(persistence.getItem(LOCAL_ROOMS_KEY) || '{}')
    Object.entries(saved).forEach(([id, room]) => localCache.set(id, room))
  } catch {
    persistence.removeItem(LOCAL_ROOMS_KEY)
  }
  return localCache
}

export function getLocalRoom(roomId) {
  loadLocalRooms()
  return localCache.get(roomId)
}

export function setLocalRoom(roomId, room) {
  loadLocalRooms()
  localCache.set(roomId, room)
}

export function deleteLocalRooms(roomIds) {
  loadLocalRooms()
  roomIds.forEach((roomId) => localCache.delete(roomId))
}

export function findLocalRoomByRoomCode(roomCode) {
  loadLocalRooms()
  return [...localCache.values()].find((room) => room.meta.roomCode === roomCode)
}

export function persistLocalRooms() {
  persistence.setItem(LOCAL_ROOMS_KEY, JSON.stringify(Object.fromEntries(localCache)))
}

export function localChannel(roomId) {
  if (!channels.has(roomId) && 'BroadcastChannel' in window) {
    channels.set(roomId, new BroadcastChannel(`jigsawmult:${roomId}`))
  }
  return channels.get(roomId)
}

export function addLocalSubscriber(roomId, listener) {
  if (!localSubscribers.has(roomId)) localSubscribers.set(roomId, new Set())
  localSubscribers.get(roomId).add(listener)
}

export function removeLocalSubscriber(roomId, listener) {
  localSubscribers.get(roomId)?.delete(listener)
  if (localSubscribers.get(roomId)?.size === 0) localSubscribers.delete(roomId)
}

export function closeLocalChannel(roomId, channel) {
  channel?.close()
  channels.delete(roomId)
}

export function publishLocal(roomId, event) {
  const localEvent = event.type === 'puzzle-ready'
    ? { type: 'snapshot', room: getLocalRoom(roomId) }
    : event
  localSubscribers.get(roomId)?.forEach((listener) => listener(localEvent))
  localChannel(roomId)?.postMessage(event)
}

export function applyLocalEvent(roomId, event) {
  const room = getLocalRoom(roomId)
  if (!room) return
  if (event.type === 'meta') room.meta = event.meta
  if (event.type === 'game') room.game = event.game || {}
  if (event.type === 'player' && event.player?.uid) room.players[event.player.uid] = event.player
  if (event.type === 'player-left') delete room.players[event.uid]
  if (event.type === 'piece' && event.piece?.id) room.pieces[event.piece.id] = event.piece
  if (event.type === 'message' && !room.chat.some((message) => message.id === event.message.id)) room.chat.push(event.message)
}

export function latestStoredRoom(roomId) {
  try {
    const saved = JSON.parse(persistence.getItem(LOCAL_ROOMS_KEY) || '{}')
    return saved[roomId] || null
  } catch {
    return null
  }
}
