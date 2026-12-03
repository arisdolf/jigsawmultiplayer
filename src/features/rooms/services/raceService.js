import { child, get, onValue, ref, runTransaction, serverTimestamp, set } from 'firebase/database'
import { database } from '../../../shared/services/firebase'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const countdownMs = 3000

function raceRef(code) {
  if (!database) throw new Error('Connect to Firebase to play a race.')
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error('Enter a six-character race code.')
  return ref(database, 'races/' + code)
}

export async function createRace(uid, levelId) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(6))
    const code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
    const room = raceRef(code)
    const result = await runTransaction(room, (race) => race ? undefined : { hostId: uid, levelId, players: { seat1: uid } }, { applyLocally: false })
    if (result.committed) return code
  }
  throw new Error('Could not reserve a race code. Try again.')
}

export async function joinRace(uid, input) {
  const code = input.trim().toUpperCase()
  const room = raceRef(code)
  const race = (await get(room)).val()
  if (!race) throw new Error('No race found with that code.')
  const players = Object.values(race.players || {})
  if (players.includes(uid)) return code
  const seat = Array.from({ length: 7 }, (_, index) => `seat${index + 2}`).find((key) => !race.players?.[key])
  if (!seat) throw new Error('This race already has eight players.')
  await runTransaction(child(room, 'players/' + seat), (player) => player ? undefined : uid, { applyLocally: false })
  return code
}

export async function readyRace(uid, code) {
  const target = child(raceRef(code), 'ready/' + uid)
  await runTransaction(target, (stamp) => stamp ? undefined : serverTimestamp(), { applyLocally: false })
}

export async function reportRaceProgress(uid, code, placed, total, placedPieces) {
  await set(child(raceRef(code), `progress/${uid}`), {
    placed: Math.max(0, Number(placed) || 0),
    total: Math.max(1, Number(total) || 1),
    placedPieces,
    updatedAt: serverTimestamp(),
  })
}

export async function finishRace(uid, code) {
  const room = raceRef(code)
  const winnerRef = child(room, 'winner')
  let winnerId
  try {
    const claim = await runTransaction(winnerRef, (winner) => winner ? undefined : { uid, at: serverTimestamp() }, { applyLocally: false })
    winnerId = claim.snapshot.child('uid').val()
  } catch (error) {
    winnerId = (await get(winnerRef)).child('uid').val()
    if (!winnerId) throw error
  }
  if (winnerId !== uid) {
    const target = child(room, 'finished/' + uid)
    if (!(await get(target)).exists()) {
      await runTransaction(target, (stamp) => stamp ? undefined : serverTimestamp(), { applyLocally: false })
    }
  }
  return winnerId
}

export function watchRace(code, onData, onError) {
  const room = raceRef(code)
  let race
  let serverTimeOffset = 0
  function emit() {
    if (race === undefined) return
    if (!race) return onData(null)
    const readyTimestamps = race.ready || {}
    const finished = { ...race.finished }
    if (race.winner) finished[race.winner.uid] = race.winner.at
    const players = Object.values(race.players || {})
    const ready = Object.fromEntries(players.map((uid) => [uid, Boolean(readyTimestamps[uid])]))
    const allReady = players.length >= 2 && players.every((uid) => readyTimestamps[uid])
    const startAt = allReady ? Math.max(...players.map((uid) => readyTimestamps[uid])) + countdownMs : null
    onData({ ...race, players: Object.fromEntries(players.map((uid) => [uid, true])), ready, finished, startAt, winnerId: race.winner?.uid || null, serverTimeOffset })
  }
  const stopClock = onValue(ref(database, '.info/serverTimeOffset'), (snapshot) => {
    serverTimeOffset = Number(snapshot.val()) || 0
    emit()
  })
  const stopRace = onValue(room, (snapshot) => { race = snapshot.val(); emit() }, onError)
  return () => { stopRace(); stopClock() }
}
