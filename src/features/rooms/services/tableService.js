import { get, ref, remove, runTransaction, set, update } from 'firebase/database'

import { database } from '../../../shared/services/firebase'

import { persistence } from '../../../shared/services/persistenceAdapter'

import { canPlayMultiplayer, isSharedRoomId as detectSharedRoomId, normalizeTableCode, sharedLevelRoomId, sharedTableCodeFromRoomId } from '../utils/sharedTable'

import { accountTableKey, accountTableListKey, localActiveLevelKey, SHARED_HISTORY_KEY, SHARED_ROOM_ID, sharedBase, TABLES_KEY } from './roomServiceShared'

import { deleteLocalRooms, persistLocalRooms } from './localRoomStore'

export { canPlayMultiplayer, normalizeTableCode, SHARED_ROOM_ID, sharedTableCodeFromRoomId }

export const newTableCode = roomCode

export function rememberLocalTable(user, code) {
  try {
    const current = JSON.parse(persistence.getItem(accountTableListKey(user.uid)) || '[]')
    const codes = new Set(Array.isArray(current) ? current : [])
    codes.add(code)
    persistence.setItem(accountTableListKey(user.uid), JSON.stringify([...codes]))
  } catch { /* ignore unreadable local membership data */ }
}

// true if the code is now owned by this account (or already was)

export async function saveUserTableCode(value, user) {
  const code = normalizeTableCode(value)
  if (!canPlayMultiplayer(user)) throw new Error('Sign in with an account to create a table.')
  if (!code) return false
  if (!persistence.isRemote) {
    const list = JSON.parse(persistence.getItem(TABLES_KEY) || '{}')
    if (list[code] && list[code] !== user.uid) return false
    list[code] = user.uid
    persistence.setItem(TABLES_KEY, JSON.stringify(list))
    persistence.setItem(accountTableKey(user.uid), code)
    return true
  }

  const userTableRef = ref(database, `userTables/${user.uid}`)
  const existingTable = await get(userTableRef)
  const existingCode = normalizeTableCode(existingTable.child('ownCode').val())
  if (existingCode && existingCode !== code) return false
  const reservation = await runTransaction(ref(database, `tableCodes/${code}`), (current) => (current == null ? user.uid : undefined))
  if (!reservation.committed && reservation.snapshot.val() !== user.uid) return false
  const ownCodeRef = ref(database, `userTables/${user.uid}/ownCode`)
  await set(ownCodeRef, code)
  return normalizeTableCode((await get(ownCodeRef)).val()) === code
}

export const registerTable = saveUserTableCode

export async function getUserTableCode(user) {
  if (!canPlayMultiplayer(user)) return null
  if (persistence.isRemote) {
    const stored = normalizeTableCode((await get(ref(database, `userTables/${user.uid}/ownCode`))).val())
    if (stored) return stored
  }
  let legacyCode = null
  try { legacyCode = normalizeTableCode(persistence.getItem(accountTableKey(user.uid))) } catch { /* local storage may be unavailable */ }
  if (legacyCode && await saveUserTableCode(legacyCode, user)) return legacyCode
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = newTableCode()
    if (await saveUserTableCode(candidate, user)) return candidate
  }
  throw new Error('Could not reserve your table code. Try again.')
}

export async function getUserTableCodes(user) {
  if (!canPlayMultiplayer(user)) return []
  const ownCode = await getUserTableCode(user)
  let joinedCodes = []
if (persistence.isRemote) {
  const snapshot = await get(ref(database, `userTables/${user.uid}/joinedCodes`))
  const codes = Object.keys(snapshot.val() || {})
  const alive = await Promise.all(codes.map(async (item) => (await get(ref(database, `tableCodes/${item}`))).exists()))
  joinedCodes = codes.filter((_, index) => alive[index])
} else {
  try {
    const saved = JSON.parse(persistence.getItem(accountTableListKey(user.uid)) || '[]')
    const tables = JSON.parse(persistence.getItem(TABLES_KEY) || '{}')
    joinedCodes = (Array.isArray(saved) ? saved : []).filter((item) => tables[item])
  } catch { /* ignore unreadable local membership data */ }
}
  return [...new Set([ownCode, ...joinedCodes].map(normalizeTableCode).filter(Boolean))]
}

export async function tableExists(value) {
  const code = normalizeTableCode(value)
  if (!code) return false
  if (!persistence.isRemote) return Boolean(JSON.parse(persistence.getItem(TABLES_KEY) || '{}')[code])
  return (await get(ref(database, `tableCodes/${code}`))).exists()
}

export function isSharedRoomId(roomId) { return detectSharedRoomId(roomId, SHARED_ROOM_ID) }

// Reserve an extra table code for this account (you can own several tables)

export async function createNewTable(user) {
  if (!canPlayMultiplayer(user)) throw new Error('Sign in with an account to create a table.')
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = newTableCode()
    if (!persistence.isRemote) {
      const list = JSON.parse(persistence.getItem(TABLES_KEY) || '{}')
      if (list[code]) continue
      list[code] = user.uid
      persistence.setItem(TABLES_KEY, JSON.stringify(list))
      rememberLocalTable(user, code)
      return code
    }
    const reservation = await runTransaction(ref(database, `tableCodes/${code}`), (current) => (current == null ? user.uid : undefined))
    if (!reservation.committed) continue
    await update(ref(database, `userTables/${user.uid}`), {
      [`ownedCodes/${code}`]: true,
      [`joinedCodes/${code}`]: true,
    })
    return code
  }
  throw new Error('Could not reserve a table code. Try again.')
}

// Everything the "Your tables" modal needs: code, owned or joined, current puzzle, last activity

export async function getUserTableDetails(user) {
  const codes = await getUserTableCodes(user)
  const ownCode = await getUserTableCode(user)
  const owned = new Set([ownCode])
  if (persistence.isRemote) {
    const snapshot = await get(ref(database, `userTables/${user.uid}/ownedCodes`))
    Object.keys(snapshot.val() || {}).forEach((code) => owned.add(code))
  } else {
    const list = JSON.parse(persistence.getItem(TABLES_KEY) || '{}')
    codes.forEach((code) => { if (list[code] === user.uid) owned.add(code) })
  }
  return Promise.all(codes.map(async (code) => {
    let activeLevelId = null
    let updatedAt = null
    if (persistence.isRemote) {
      try {
        const state = await get(ref(database, `tableState/${code}`))
        activeLevelId = state.child('activeLevelId').val()
        updatedAt = state.child('updatedAt').val()
      } catch { /* show the table without puzzle info */ }
    } else {
      activeLevelId = persistence.getItem(localActiveLevelKey(code))
    }
    return { code, owned: owned.has(code), activeLevelId, updatedAt }
  }))
}

function roomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return [...bytes].map((value) => alphabet[value % alphabet.length]).join('')
}

export async function deleteTable(user, value, levelIds = []) {
  const code = normalizeTableCode(value)
  if (!code) throw new Error('Invalid table code.')
  if (!canPlayMultiplayer(user)) throw new Error('Sign in with an account to delete a table.')
  const roomIds = levelIds.map((id) => sharedLevelRoomId(code, id, SHARED_ROOM_ID))

  if (!persistence.isRemote) {
    const list = JSON.parse(persistence.getItem(TABLES_KEY) || '{}')
    if (list[code] !== user.uid) throw new Error('Only the host can delete this table.')
    delete list[code]
    persistence.setItem(TABLES_KEY, JSON.stringify(list))
    try {
      const joined = JSON.parse(persistence.getItem(accountTableListKey(user.uid)) || '[]')
      persistence.setItem(accountTableListKey(user.uid), JSON.stringify(joined.filter((item) => item !== code)))
      if (persistence.getItem(accountTableKey(user.uid)) === code) persistence.removeItem(accountTableKey(user.uid))
    } catch { /* ignore unreadable local data */ }
    persistence.removeItem(localActiveLevelKey(code))
    persistence.removeItem(`${SHARED_HISTORY_KEY}-${sharedBase(code)}`)
    deleteLocalRooms(roomIds)
    persistLocalRooms()
    return
  }

  const owner = (await get(ref(database, `tableCodes/${code}`))).val()
  if (owner !== user.uid) throw new Error('Only the host can delete this table.')
  const patch = {
    [`tableState/${code}`]: null,
    [`tableHistory/${code}`]: null,
    [`userTables/${user.uid}/ownedCodes/${code}`]: null,
    [`userTables/${user.uid}/joinedCodes/${code}`]: null,
  }
  for (const id of roomIds) {
    const meta = await get(ref(database, `rooms/${id}/meta`))
    if (meta.exists()) patch[`rooms/${id}`] = null
  }
  const own = normalizeTableCode((await get(ref(database, `userTables/${user.uid}/ownCode`))).val())
  if (own === code) patch[`userTables/${user.uid}/ownCode`] = null
  await update(ref(database), patch)
  await remove(ref(database, `tableCodes/${code}`)) // last, so ownership checks pass above
}
