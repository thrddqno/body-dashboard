import type { DailyLog, DashboardDay, Workout } from '../../api/contracts'
import { dateLabel, shiftDate, shortDate } from '../../utils/format'
import { hoursText } from '../../utils/sleep'
import { nameKey } from '../workouts/rest'

type Sleep = Pick<DailyLog, 'sleepMinutes' | 'energy'>

/** Done means sleep and energy. Background.java has the same rule for the reminder and the widgets. */
export const checkedIn = (log: Sleep | null | undefined) => log?.sleepMinutes != null && log.energy != null

export function stillMissing(log: Sleep | null | undefined, weighed: boolean) {
  const left = [log?.sleepMinutes == null && 'sleep', log?.energy == null && 'energy'].filter(Boolean).join(' and ')
  return `${weighed ? 'Weight saved. ' : ''}${left[0]?.toUpperCase() ?? ''}${left.slice(1)} left.`
}

/** What is left of this or a coming week, or what was done in a past one. Counts the days as the strip shows them. */
export function weekCount(days: DashboardDay[], today: string) {
  const count = (...statuses: DashboardDay['status'][]) => days.filter((day) => statuses.includes(day.status)).length
  const [left, done] = [count('TODAY', 'PLANNED'), count('DONE')]
  return left && days.at(-1)!.date >= today
    ? { count: `${left} gym ${left === 1 ? 'day' : 'days'}`, word: days[0]!.date > today ? 'planned' : 'left' }
    : { count: `${done} ${done === 1 ? 'workout' : 'workouts'}`, word: 'done' }
}

const weekdayName = (date: string) => dateLabel(date, { weekday: 'long' })
const mondayOf = (date: string) => shiftDate(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))

/** Where a missed workout can move, or whether a moved one can come back. */
export function moveOf(day: DashboardDay, days: DashboardDay[], today: string) {
  const moved = day.status === 'MOVED' ? days.find((item) => item.date === day.movedTo) : undefined
  return {
    moveTo: day.status === 'MISSED' ? day.canMoveTo : null,
    canUndo: day.status === 'MOVED' && moved?.status !== 'DONE',
    /** A moved workout, or one of another week, could not move to a free day either. */
    full:
      day.status === 'MISSED' &&
      !day.canMoveTo &&
      !day.movedFrom &&
      days.some((item) => item.date === today) &&
      !days.some((item) => item.date > today && item.status === 'REST'),
  }
}

/** How to say a coming day: today, tomorrow, on Friday, next Thursday or on Jan 20. */
export function dayPhrase(date: string, today: string) {
  if (date === today) return 'today'
  if (date === shiftDate(today, 1)) return 'tomorrow'
  const weeks = (Date.parse(mondayOf(date)) - Date.parse(mondayOf(today))) / (7 * 86_400_000)
  return weeks === 0 ? `on ${weekdayName(date)}` : weeks === 1 ? `next ${weekdayName(date)}` : `on ${shortDate(date)}`
}

/** "Tomorrow’s workout" only when it is tomorrow. */
export function previewTitle(date: string, today: string) {
  const phrase = dayPhrase(date, today)
  if (phrase === 'today' || phrase === 'tomorrow') return `${phrase[0]!.toUpperCase()}${phrase.slice(1)}’s workout`
  return phrase.startsWith('on ') && phrase.endsWith('day')
    ? `${weekdayName(date)}’s workout`
    : `Workout of ${dateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}`
}

/** What was logged for a day, without advice. */
export function dayFacts(log: Sleep | null | undefined, isToday: boolean) {
  const slept = log?.sleepMinutes != null && `you slept ${hoursText(log.sleepMinutes)}`
  const energy = log?.energy && `your energy ${isToday ? 'is' : 'was'} ${log.energy.toLowerCase().replaceAll('_', ' ')}`
  const text = [slept, energy].filter(Boolean).join(' and ')
  return text && `${text[0]!.toUpperCase()}${text.slice(1)}.`
}

/** The days that count as the week of a saved analysis: Monday to the day it was made, in Manila. */
export const sameWeek = (date: string, generatedAt: string) =>
  mondayOf(date) === mondayOf(new Date(generatedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))

/** The first planned workout of the coming days, or the next one of the given name. */
export const nextWorkout = (coming: DashboardDay[], name?: string | null) =>
  coming.find(
    (day) =>
      (day.status === 'PLANNED' || day.status === 'TODAY') &&
      day.workoutType != null &&
      (name == null || nameKey(day.workoutType) === nameKey(name)),
  )

/** The first missed workout of the week that was not done on a later day. Only a suggestion: the counts have their own rule. */
export const missedToDo = (week: DashboardDay[], workouts: Workout[]) =>
  week.find(
    (day) =>
      day.status === 'MISSED' &&
      !workouts.some(
        (item) =>
          item.status === 'COMPLETED' &&
          item.date > day.date &&
          nameKey(item.workoutType) === nameKey(day.workoutType ?? ''),
      ),
  )
