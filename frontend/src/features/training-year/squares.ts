import type { TrainingDay } from '../../api/contracts'
import { dateLabel, shiftDate } from '../../utils/format'

export type Metric = 'sets' | 'volumeKg'

/** 0 for Monday to 6 for Sunday. */
export const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7

/** From 1 to 4 compared with the best day, or 0 without training. A day of bodyweight sets still counts as trained. */
export function level(day: TrainingDay | undefined, best: number, metric: Metric) {
  if (!day) return 0
  return best > 0 ? Math.max(1, Math.ceil((day[metric] / best) * 4)) : 1
}
export const bestOf = (days: TrainingDay[], metric: Metric) => Math.max(0, ...days.map((day) => day[metric]))

export function totals(days: TrainingDay[]) {
  return {
    days: days.length,
    sets: days.reduce((sum, day) => sum + day.sets, 0),
    volumeKg: Math.round(days.reduce((sum, day) => sum + day.volumeKg, 0)),
  }
}

/** A year, or the 53 weeks up to this one. */
export function rangeOf(year: string, today: string) {
  if (year) return { from: `${year}-01-01`, to: `${year}-12-31` }
  return { from: shiftDate(today, -weekday(today) - 52 * 7), to: today }
}

/** One column per week from Monday, and the month names above the week each month starts in. */
export function squares(from: string, to: string) {
  const offset = weekday(from)
  const dates: { date: string; column: number; row: number }[] = []
  const months: { label: string; column: number }[] = []
  for (let date = from, index = offset; date <= to; date = shiftDate(date, 1), index++) {
    const column = Math.floor(index / 7)
    dates.push({ date, column, row: index % 7 })
    if (date.endsWith('-01')) months.push({ label: dateLabel(date, { month: 'short' }), column })
  }
  return { dates, months, columns: (dates.at(-1)?.column ?? 0) + 1 }
}

export function monthRange(month: string) {
  const from = `${month}-01`
  const next = shiftDate(from, 31).slice(0, 7)
  return { from, to: shiftDate(`${next}-01`, -1) }
}

/** The month to look back on: this one on its last day, or the one before during the first week. */
export function recapMonth(today: string) {
  if (shiftDate(today, 1).endsWith('-01')) return today.slice(0, 7)
  return Number(today.slice(8)) <= 7 ? shiftDate(today, -7).slice(0, 7) : null
}
