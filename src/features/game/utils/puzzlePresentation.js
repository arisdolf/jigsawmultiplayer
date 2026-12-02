export function normalizeRotation(value) {
  const rotation = Number(value)
  return [0, 90, 180, 270].includes(rotation) ? rotation : 0
}

function durationParts(total) {
  const seconds = Math.max(0, Math.floor(Number(total) || 0))
  return {
    seconds,
    hours: Math.floor(seconds / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    totalMinutes: Math.floor(seconds / 60),
    remainingSeconds: seconds % 60,
  }
}

export function formatDuration(total) {
  if (!Number.isFinite(Number(total)) || Number(total) <= 0) return 'Not yet'
  const { hours, minutes, remainingSeconds } = durationParts(total)
  return hours ? `${hours}h ${minutes}m` : `${minutes}m ${remainingSeconds.toString().padStart(2, '0')}s`
}

export function formatCompletionDuration(total) {
  const { totalMinutes, remainingSeconds } = durationParts(total)
  return `${totalMinutes}m ${remainingSeconds}s`
}

export function formatTotalDuration(total) {
  const { seconds, hours, minutes, totalMinutes } = durationParts(total)
  if (hours) return `${hours}h ${minutes}m`
  if (totalMinutes) return `${totalMinutes}m`
  return `${seconds}s`
}

export function formatElapsedTime(totalSeconds) {
  const { hours, minutes, remainingSeconds } = durationParts(totalSeconds)
  return `${hours ? `${hours}:` : ''}${String(minutes).padStart(hours ? 2 : 1, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

export function formatClockTime(timestamp) {
  if (!timestamp) return ''
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp))
}

