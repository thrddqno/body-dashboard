import { api } from '../../api/client'
import type { DashboardDay, Workout } from '../../api/contracts'
import { shiftDate } from '../../utils/format'
import { isRest } from './rest'

/** A logged workout, or a gym day that passed with nothing logged, which has no ID. */
export type HistoryRow = Omit<Workout, 'id' | 'createdAt' | 'updatedAt'> & { id: Workout['id'] | null }

export const historyKey = (row: HistoryRow) => row.id ?? row.date
/** A missed day without a workout opens on Today, where it can still be logged. */
export const historyUrl = (row: HistoryRow) => (row.id == null ? `/?date=${row.date}` : `/training/workouts/${row.id}`)

/** Newest first. The status of each day decides what was missed, so this always agrees with Today. */
export function historyRows(workouts: Workout[], days: DashboardDay[]): HistoryRow[] {
  const missed = days.filter((day) => day.status === 'MISSED')
  const missedDates = new Set(missed.map((day) => day.date))
  const logged = workouts.map((workout) =>
    workout.status === 'PLANNED' && !isRest(workout.workoutType) && missedDates.has(workout.date)
      ? { ...workout, status: 'MISSED' as const }
      : workout,
  )
  const notLogged = missed
    .filter((day) => !day.session)
    .map((day) => ({
      id: null,
      date: day.date,
      workoutType: day.workoutType ?? 'Workout',
      status: 'MISSED' as const,
      notes: null,
      exercises: [],
      sets: 0,
      volumeKg: 0,
      newRecords: 0,
    }))
  return [...logged, ...notLogged].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/** From the first logged workout on, because the schedule also covers days from before anything was tracked. */
export async function loadHistory(today: string, signal?: AbortSignal) {
  const workouts = await api.workouts(undefined, signal)
  const first = workouts.reduce((date, workout) => (workout.date < date ? workout.date : date), today)
  const ranges: { from: string; to: string }[] = []
  // The server answers at most a year at a time.
  for (let from = first; from <= today; from = shiftDate(from, 365)) {
    const to = shiftDate(from, 364)
    ranges.push({ from, to: to < today ? to : today })
  }
  const days = await Promise.all(ranges.map((range) => api.days(range, signal)))
  return historyRows(workouts, days.flat())
}
