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
