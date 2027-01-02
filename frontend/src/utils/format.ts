const numbers = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 })
const dateOptions: Intl.DateTimeFormatOptions = { timeZone: 'UTC' }

export function formatValue(value: number | null | undefined, unit = '') {
  if (value == null) return 'Not recorded'
  const formatted = numbers.format(value)
  return unit ? `${formatted}${unit === '%' ? '' : ' '}${unit}` : formatted
}

export const formatChange = (value: number | null | undefined, unit: string) =>
  value != null && value > 0 ? `+${formatValue(value, unit)}` : formatValue(value, unit)

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('en-PH', { ...options, ...dateOptions }).format(new Date(`${date}T00:00:00Z`))
}

export const fullDate = (date: string) =>
  dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const shortDate = (date: string) => dateLabel(date, { month: 'short', day: 'numeric' })
export const recordDate = (date: string) => dateLabel(date, { month: 'short', day: 'numeric', year: 'numeric' })
export const timestamp = (value: string) =>
  new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
export const shortTimestamp = (value: string) =>
  new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))

/** The time for today, or the date as well for any other day. */
export const syncTime = (value: string) =>
  localDate(new Date(value)) === localDate()
    ? new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit' }).format(new Date(value))
    : shortTimestamp(value)

export function localDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function dateRange(from: string, to: string) {
  if (from === to) return recordDate(from)
  const start = from.slice(0, 4) === to.slice(0, 4) ? shortDate(from) : recordDate(from)
  return `${start} – ${recordDate(to)}`
}

/** Display-only conversion; one decimal, matching backend hour rounding. */
export function minutesToHours(minutes: number, decimals = 1) {
  return Number((minutes / 60).toFixed(decimals))
}

/** A running clock, such as 4:05 or 1:04:05. */
export function elapsedTime(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  const pad = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(seconds % 60)}`
}

/** How long something took, such as 55 min or 1 h 5 min. */
export function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ')
}

export const hoursToMinutes = (hours: number) => Math.round(hours * 60)

const fullBodyDays: Record<string, string> = {
  FULL_BODY_1: 'Full Body A',
  FULL_BODY_2: 'Full Body B',
  FULL_BODY_3: 'Full Body C',
}

export function workoutType(type: string) {
  if (fullBodyDays[type]) return fullBodyDays[type]
  if (type === 'FULLBODY') return 'Full body'
  if (type !== type.toUpperCase()) return type
  return type
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word[0] + word.slice(1).toLowerCase())
    .join(' ')
}
