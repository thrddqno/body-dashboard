import type { DailyLog, DashboardDay, Workout } from '../../api/contracts'
import { checkedIn, dayDetail, dayName, missedToDo, nextWorkout, stillMissing } from './model'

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

describe('what a day says', () => {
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
  const say = (date: string, days = week(), today = wednesday) =>
    dayDetail(
      days.find((item) => item.date === date)!,
      days,
      today,
    )

  it('says it in one line', () => {
    expect(say('2025-12-29').text).toBe('Gym day done.')
    expect(say(wednesday).text).toBe('Gym day planned.')
    expect(say('2026-01-01').text).toBe('Rest day. Next gym day is Saturday.')
    expect(say('2026-01-04').text).toBe('No gym day planned.')
    expect(say('2026-01-01', week({ '2026-01-03': { status: 'REST' } })).text).toBe('Rest day.')
  })
  it('offers the free day of a missed one, or says there is none', () => {
    expect(say('2025-12-30', week({ '2025-12-30': { canMoveTo: '2026-01-01' } }))).toEqual({
      text: 'Gym day missed. Thursday is free.',
      moveTo: '2026-01-01',
      canUndo: false,
    })
    const full = week({ '2026-01-01': { status: 'PLANNED' }, '2026-01-02': { status: 'PLANNED' } })
    expect(say('2025-12-30', full)).toMatchObject({
      text: 'Gym day missed. No free day left this week.',
      moveTo: null,
    })
  })
  it('offers nothing for a made-up, moved or older missed day', () => {
    expect(say('2025-12-30')).toEqual({ text: 'Gym day missed.', moveTo: null, canUndo: false })
    const target = week({
      '2025-12-30': { movedFrom: '2025-12-29' },
      '2026-01-01': { status: 'PLANNED' },
      '2026-01-02': { status: 'PLANNED' },
    })
    expect(say('2025-12-30', target).text).toBe('Gym day missed.')
    expect(say('2025-12-30', week(), '2026-01-07').text).toBe('Gym day missed.')
  })
  it('undoes a move until its workout is done', () => {
    const moved = { status: 'MOVED', movedTo: '2026-01-01' } as const
    expect(say('2025-12-30', week({ '2025-12-30': moved }))).toEqual({
      text: 'Moved to Thursday.',
      moveTo: null,
      canUndo: true,
    })
    const done = week({ '2025-12-30': moved, '2026-01-01': { status: 'DONE' } })
    expect(say('2025-12-30', done).canUndo).toBe(false)
  })
})
