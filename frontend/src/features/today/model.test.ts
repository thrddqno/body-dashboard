import type { DailyLog, DashboardDay, Workout } from '../../api/contracts'
import { shiftDate } from '../../utils/format'
import {
  checkedIn,
  dayFacts,
  dayPhrase,
  missedToDo,
  moveOf,
  nextWorkout,
  previewTitle,
  sameWeek,
  stillMissing,
  weekCount,
} from './model'

const log = (values: Partial<DailyLog>) => values as DailyLog
const day = (date: string, status: DashboardDay['status'], workoutType: string | null = null) =>
  ({ date, status, workoutType, canMoveTo: null }) as DashboardDay
const done = (date: string, workoutType: string) => ({ date, workoutType, status: 'COMPLETED' }) as Workout

it('is checked in once sleep and energy are recorded, whatever else is', () => {
  expect(checkedIn(null)).toBe(false)
  expect(checkedIn(log({ sleepMinutes: 420, steps: 6000, estimatedCalories: 2000 }))).toBe(false)
  expect(checkedIn(log({ sleepMinutes: 420, energy: 'HIGH' }))).toBe(true)
  expect(stillMissing(null, true)).toBe('Weight saved. Sleep and energy left.')
  expect(stillMissing(log({ sleepMinutes: 420 }), false)).toBe('Energy left.')
})

it('names the days around today', () => {
  // A Friday.
  const today = '2027-01-01'
  const names = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-07', '2027-01-20'].map((date) => [
    dayPhrase(date, today),
    previewTitle(date, today),
  ])
  expect(names).toEqual([
    ['today', 'Today’s workout'],
    ['tomorrow', 'Tomorrow’s workout'],
    ['on Sunday', 'Sunday’s workout'],
    ['next Thursday', 'Workout of Thursday, Jan 7'],
    ['on Jan 20', 'Workout of Wednesday, Jan 20'],
  ])
})

it('finds the next planned workout, or the next of a name', () => {
  const days = [day('2026-01-07', 'REST'), day('2026-01-08', 'PLANNED', 'LOWER_A'), day('2026-01-09', 'PLANNED', 'B')]
  expect(nextWorkout(days)?.date).toBe('2026-01-08')
  expect(nextWorkout(days, 'b')?.date).toBe('2026-01-09')
  expect(nextWorkout(days, 'UPPER_A')).toBeUndefined()
  expect(nextWorkout([])).toBeUndefined()
})

it('says only what was logged', () => {
  const values = { sleepMinutes: 244, energy: 'VERY_LOW' } as const
  expect(dayFacts(values, true)).toBe('You slept 4h 4m and your energy is very low.')
  expect(dayFacts({ sleepMinutes: null, energy: 'HIGH' }, false)).toBe('Your energy was high.')
  expect(dayFacts(null, true)).toBe('')
})

it('knows the week of an analysis by the clock in Manila', () => {
  // Monday 7 AM in Manila is still Sunday in UTC.
  expect(sameWeek('2027-01-04', '2027-01-03T23:00:00Z')).toBe(true)
  expect(sameWeek('2027-01-03', '2027-01-03T23:00:00Z')).toBe(false)
})

it('counts what is left of this week, and what was done in a past one', () => {
  const days = ['DONE', 'MISSED', 'TODAY', 'REST', 'PLANNED', 'REST', 'PLANNED'].map((status, index) =>
    day(shiftDate('2026-01-05', index), status as DashboardDay['status']),
  )
  expect(weekCount(days, '2026-01-07')).toEqual({ count: '3 gym days', word: 'left' })
  expect(weekCount(days, '2026-01-01')).toEqual({ count: '3 gym days', word: 'planned' })
  expect(weekCount([day('2026-01-05', 'DONE')], '2026-01-07')).toEqual({ count: '1 workout', word: 'done' })
})

it('offers a missed workout until it was made up', () => {
  const week = [day('2026-01-05', 'MISSED', 'UPPER_A'), day('2026-01-06', 'MISSED', 'LOWER_A')]
  expect(missedToDo(week, [])?.workoutType).toBe('UPPER_A')
  expect(missedToDo(week, [done('2026-01-07', 'Upper A')])?.workoutType).toBe('LOWER_A')
  // Done before its day, so it was not a make-up.
  expect(missedToDo(week, [done('2026-01-05', 'LOWER_A')])?.workoutType).toBe('UPPER_A')
})

describe('moving a missed workout', () => {
  const wednesday = '2025-12-31'
  // A week across the new year. Thursday and Friday are free.
  const week = (over: Record<string, Partial<DashboardDay>> = {}) =>
    [
      day('2025-12-29', 'DONE'),
      day('2025-12-30', 'MISSED'),
      day(wednesday, 'TODAY'),
      day('2026-01-01', 'REST'),
      day('2026-01-02', 'REST'),
      day('2026-01-03', 'PLANNED'),
      day('2026-01-04', 'NO_PLAN'),
    ].map((item) => ({ ...item, ...over[item.date] }))
  const move = (days = week(), today = wednesday) => moveOf(days[1]!, days, today)
  const nothing = { moveTo: null, canUndo: false, full: false }

  it('offers the free day, or says there is none', () => {
    expect(move(week({ '2025-12-30': { canMoveTo: '2026-01-01' } }))).toEqual({ ...nothing, moveTo: '2026-01-01' })
    const full = { '2026-01-01': { status: 'PLANNED' }, '2026-01-02': { status: 'PLANNED' } } as const
    expect(move(week(full))).toEqual({ ...nothing, full: true })
    expect(move(week({ ...full, '2025-12-30': { movedFrom: '2025-12-29' } }))).toEqual(nothing)
  })
  it('offers nothing for a made-up or older missed day', () => {
    expect(move()).toEqual(nothing)
    expect(move(week(), '2026-01-07')).toEqual(nothing)
  })
  it('undoes a move until its workout is done', () => {
    const moved = { status: 'MOVED', movedTo: '2026-01-01' } as const
    expect(move(week({ '2025-12-30': moved }))).toEqual({ ...nothing, canUndo: true })
    expect(move(week({ '2025-12-30': moved, '2026-01-01': { status: 'DONE' } }))).toEqual(nothing)
  })
})
