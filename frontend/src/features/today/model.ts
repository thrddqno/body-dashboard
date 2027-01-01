import type { DailyLog, DashboardDay, Workout } from '../../api/contracts'
import { dateLabel, shiftDate, shortDate } from '../../utils/format'
import { nameKey } from '../workouts/rest'

type Sleep = Pick<DailyLog, 'sleepMinutes' | 'energy'>

/** Done means sleep and energy. Background.java has the same rule for the reminder and the widgets. */
export const checkedIn = (log: Sleep | null | undefined) => log?.sleepMinutes != null && log.energy != null

export function stillMissing(log: Sleep | null | undefined, weighed: boolean) {
  const left = [log?.sleepMinutes == null && 'sleep', log?.energy == null && 'energy'].filter(Boolean).join(' and ')
  return `${weighed ? 'Weight saved. ' : ''}${left[0]?.toUpperCase() ?? ''}${left.slice(1)} left.`
}

/** Counts the days as the week strip shows them. A workout done on a rest day makes it a gym day. */
export function gymDays(days: DashboardDay[]) {
  const count = (...statuses: DashboardDay['status'][]) => days.filter((day) => statuses.includes(day.status)).length
  return { done: count('DONE'), all: count('DONE', 'MISSED', 'TODAY', 'PLANNED') }
}

const weekdayName = (date: string) => dateLabel(date, { weekday: 'long' })

/** What the card under the week says about a day, and whether its workout can move or move back. */
export function dayDetail(day: DashboardDay, days: DashboardDay[], today: string) {
  const { status, movedTo, movedFrom, canMoveTo } = day
  const detail = { text: 'No gym day planned.', moveTo: null as string | null, canUndo: false }
  if (status === 'DONE') return { ...detail, text: 'Gym day done.' }
  if (status === 'TODAY' || status === 'PLANNED') return { ...detail, text: 'Gym day planned.' }
  if (status === 'REST') {
    const next = days.find((item) => item.date > day.date && (item.status === 'TODAY' || item.status === 'PLANNED'))
    return { ...detail, text: `Rest day.${next ? ` Next gym day is ${weekdayName(next.date)}.` : ''}` }
  }
  if (status === 'MOVED' && movedTo) {
    const done = days.find((item) => item.date === movedTo)?.status === 'DONE'
    return { ...detail, text: `Moved to ${weekdayName(movedTo)}.`, canUndo: !done }
  }
  if (status === 'MISSED') {
    if (canMoveTo) return { ...detail, text: `Gym day missed. ${weekdayName(canMoveTo)} is free.`, moveTo: canMoveTo }
    // A moved workout, or one of another week, could not move to a free day either.
    const full =
      !movedFrom &&
      days.some((item) => item.date === today) &&
      !days.some((item) => item.date > today && item.status === 'REST')
    return { ...detail, text: `Gym day missed.${full ? ' No free day left this week.' : ''}` }
  }
  return detail
}

/** How to say a coming day: tomorrow, Friday or Jan 20. */
export function dayName(date: string, today: string) {
  if (date === shiftDate(today, 1)) return 'tomorrow'
  return date < shiftDate(today, 7) ? dateLabel(date, { weekday: 'long' }) : shortDate(date)
}

export const nextWorkout = (coming: DashboardDay[]) => coming.find((day) => day.status === 'PLANNED')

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
