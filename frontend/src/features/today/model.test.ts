import type { DailyLog, DashboardDay, Workout } from '../../api/contracts'
import { checkedIn, dayName, missedToDo, nextWorkout, stillMissing } from './model'

const log = (values: Partial<DailyLog>) => values as DailyLog
const day = (date: string, status: DashboardDay['status'], workoutType: string | null = null) =>
  ({ date, status, workoutType }) as DashboardDay
const done = (date: string, workoutType: string) => ({ date, workoutType, status: 'COMPLETED' }) as Workout

it('is checked in once sleep and energy are recorded, whatever else is', () => {
  expect(checkedIn(null)).toBe(false)
  expect(checkedIn(log({ sleepMinutes: 420, steps: 6000, estimatedCalories: 2000 }))).toBe(false)
  expect(checkedIn(log({ sleepMinutes: 420, energy: 'HIGH' }))).toBe(true)
  expect(stillMissing(null, true)).toBe('Weight saved. Sleep and energy left.')
  expect(stillMissing(log({ sleepMinutes: 420 }), false)).toBe('Energy left.')
})

it('names the days around today', () => {
  expect(dayName('2026-01-07', '2026-01-06')).toBe('tomorrow')
  expect(dayName('2026-01-09', '2026-01-06')).toBe('Friday')
  expect(dayName('2026-01-20', '2026-01-06')).toBe('Jan 20')
})

it('finds the next planned workout', () => {
  const days = [day('2026-01-07', 'REST'), day('2026-01-08', 'PLANNED', 'LOWER_A'), day('2026-01-09', 'PLANNED', 'B')]
  expect(nextWorkout(days)?.date).toBe('2026-01-08')
  expect(nextWorkout([])).toBeUndefined()
})

it('offers a missed workout until it was made up', () => {
  const week = [day('2026-01-05', 'MISSED', 'UPPER_A'), day('2026-01-06', 'MISSED', 'LOWER_A')]
  expect(missedToDo(week, [])?.workoutType).toBe('UPPER_A')
  expect(missedToDo(week, [done('2026-01-07', 'Upper A')])?.workoutType).toBe('LOWER_A')
  // Done before its day, so it was not a make-up.
  expect(missedToDo(week, [done('2026-01-05', 'LOWER_A')])?.workoutType).toBe('UPPER_A')
})
