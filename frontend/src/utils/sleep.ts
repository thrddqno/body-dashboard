import { weekdays, type DailyLog, type HabitTargets, type LateReason, type SleepTarget } from '../api/contracts'
import { shiftDate } from './format'

/** Minutes between two clock times, over midnight when needed. */
export function sleepMinutes(start: string, end: string) {
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return null
  if ([start, end].some((value) => Number(value.slice(0, 2)) > 23 || Number(value.slice(3)) > 59)) return null
  const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  const duration = (toMinutes(end) - toMinutes(start) + 1440) % 1440
  return duration || null
}

/**
 * Two clock times as the local date-times of the night that ended on `date`. A bedtime that is not before the wake time
 * was the evening before. Without a wake time, noon decides.
 */
export function nightOf(date: string, start: string, wake: string) {
  const evening = start >= (wake || '12:00')
  return {
    sleepStart: start ? `${evening ? shiftDate(date, -1) : date}T${start}:00` : null,
    wakeTime: wake ? `${date}T${wake}:00` : null,
  }
}

/** The clock time of a date-time, as a time input takes it. */
export const clockOf = (time: string | null | undefined) => time?.slice(11, 16) ?? ''

/** 23:30 as 11:30 PM. Seconds are ignored. */
export function clockText(clock: string) {
  const hour = Number(clock.slice(0, 2))
  return `${hour % 12 || 12}:${clock.slice(3, 5)} ${hour < 12 ? 'AM' : 'PM'}`
}

/** 6h 20m */
export const hoursText = (minutes: number) =>
  [minutes >= 60 && `${Math.floor(minutes / 60)}h`, (minutes % 60 || !minutes) && `${minutes % 60}m`]
    .filter(Boolean)
    .join(' ')

/** 11:30 PM to 6:00 AM. Null when no time was recorded. */
export function nightTimes({ sleepStart, wakeTime }: Partial<DailyLog>) {
  if (!sleepStart && !wakeTime) return null
  const start = sleepStart && clockText(clockOf(sleepStart))
  const wake = wakeTime && clockText(clockOf(wakeTime))
  return start && wake ? `${start} to ${wake}` : start ? `Asleep from ${start}` : `Awake at ${wake}`
}

/** 11:30 PM to 6:00 AM, 6h 20m asleep. Null when no time was recorded. */
export function nightText(log: Partial<DailyLog>) {
  const times = nightTimes(log)
  return times && log.sleepMinutes != null ? `${times}, ${hoursText(log.sleepMinutes)} asleep` : times
}

/** 11:00 PM to 6:30 AM */
export const targetText = ({ bedtime, wakeTime }: SleepTarget) => `${clockText(bedtime)} to ${clockText(wakeTime)}`

/** The set that applies on a day: the latest one that started by then. */
export const targetsOn = (targets: HabitTargets[], date: string) =>
  targets
    .filter((item) => item.startsOn <= date)
    .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1))
    .at(-1)

/** HabitService.isLateBedtime: more than an hour past the target of the day of waking up. */
export function lateBedtime(targets: HabitTargets[], date: string, sleepStart: string | null | undefined) {
  const target = targetsOn(targets, date)?.sleep[weekdays[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]!]
  if (!target || !sleepStart) return false
  const evening = target.bedtime >= target.wakeTime
  const bedtime = `${evening ? shiftDate(date, -1) : date}T${target.bedtime}Z`
  return Date.parse(`${sleepStart}Z`) - Date.parse(bedtime) > 3_600_000
}

export const lateReasonText = (reason: LateReason) =>
  reason === 'CANT_SLEEP' ? 'Couldn’t sleep' : reason[0] + reason.slice(1).toLowerCase()
