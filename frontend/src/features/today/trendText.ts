import type { DayTrends } from '../../api/contracts'
import { dateLabel, formatValue, shiftDate } from '../../utils/format'
import { clockText, hoursText } from '../../utils/sleep'

/** Minutes from the midnight a day starts with. A bedtime of the evening before is negative. */
const minutesOn = (date: string, time: string) =>
  Math.round((Date.parse(`${time}Z`) - Date.parse(`${date}T00:00:00Z`)) / 60_000)

const weekdayName = (date: string) => dateLabel(date, { weekday: 'long' })

/** The nights as parts of one shared clock, from before the earliest bedtime to after the latest wake time. */
export function nightsChart(nights: DayTrends['nights']) {
  const rows = nights.map(({ date, sleepStart, wakeTime, sleepMinutes }) => ({
    date,
    sleepMinutes,
    from: sleepStart && minutesOn(date, sleepStart),
    to: wakeTime && minutesOn(date, wakeTime),
  }))
  const times = rows.flatMap(({ from, to }) => [from, to]).filter((time) => typeof time === 'number')
  if (!times.length) return null
  const start = Math.floor(Math.min(...times) / 60) * 60
  // At least an hour, and whole hours on both sides of the middle.
  const end = start + Math.max(Math.ceil((Math.max(...times) - start) / 120), 1) * 120
  const clock = (minutes: number) =>
    clockText(new Date(minutes * 60_000).toISOString().slice(11, 16)).replace(':00', '')
  return {
    rows: rows.map((row) => ({
      ...row,
      from: typeof row.from === 'number' ? (row.from - start) / (end - start) : null,
      to: typeof row.to === 'number' ? (row.to - start) / (end - start) : null,
    })),
    axis: [clock(start), clock((start + end) / 2), clock(end)],
  }
}

/** "Thursday, 4 hours later than Wednesday". Compared by the clock, so 11 PM is an hour before midnight. */
export function bedtimeText(nights: DayTrends['nights']) {
  const [latest, before] = nights.filter((night) => night.sleepStart).reverse()
  if (!latest) return null
  const name = weekdayName(latest.date)
  const time = clockText(latest.sleepStart!.slice(11, 16))
  if (!before) return { time, text: name }
  const change = minutesOn(latest.date, latest.sleepStart!) - minutesOn(before.date, before.sleepStart!)
  const size = Math.abs(change)
  if (size < 15) return { time, text: `${name}, about the same as ${weekdayName(before.date)}` }
  const hours = Math.round(size / 60)
  const amount = size < 60 ? hoursText(size).replace('m', ' min') : `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  return { time, text: `${name}, ${amount} ${change > 0 ? 'later' : 'earlier'} than ${weekdayName(before.date)}` }
}

/** The change of the 7-day average, or null without an earlier one. */
export function weightText({ averageKg, weekBeforeKg }: DayTrends['weight']) {
  if (averageKg == null || weekBeforeKg == null) return null
  const change = Math.round((averageKg - weekBeforeKg) * 10) / 10
  return change === 0
    ? 'about the same as the week before'
    : `${change > 0 ? 'up' : 'down'} ${formatValue(Math.abs(change), 'kg')} on the week before`
}

/** Dots for weigh-ins and a line for the average, in a box of the given size. Days without one leave a gap in the dots. */
export function weightChart(
  { points }: DayTrends['weight'],
  date: string,
  width: number,
  height: number,
  edge: number,
) {
  const first = shiftDate(date, -20)
  const values = points.flatMap((point) => [point.weightKg, point.averageKg ?? point.weightKg])
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const x = (day: string) =>
    Math.round(edge + ((Date.parse(day) - Date.parse(first)) / 86_400_000 / 20) * (width - 2 * edge))
  // A flat line sits in the middle.
  const y = (value: number) =>
    Math.round(high === low ? height / 2 : edge + ((high - value) / (high - low)) * (height - 2 * edge))
  return {
    first,
    dots: points.map((point) => ({ date: point.date, x: x(point.date), y: y(point.weightKg) })),
    line: points
      .filter((point) => point.averageKg != null)
      .map((point) => `${x(point.date)},${y(point.averageKg!)}`)
      .join(' '),
  }
}
