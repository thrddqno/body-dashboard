import type { DailyLog, DashboardDay, Workout } from '../api/contracts'
import { dayCard, daySide, finishedOn, photoIdFor } from './dayCard'
import { coverCard } from './card'

const date = '2026-01-05'
const day = (status: DashboardDay['status'], workoutType: string | null = 'UPPER_A') =>
  ({ date, status, workoutType }) as DashboardDay
const log = (over: Partial<DailyLog> = {}) =>
  ({ sleepMinutes: 450, steps: 8421, energy: 'VERY_HIGH', estimatedCalories: 2150, ...over }) as DailyLog
const workout = (over: Partial<Workout> = {}) =>
  ({
    id: 1,
    date,
    workoutType: 'UPPER_A',
    status: 'COMPLETED',
    sets: 12,
    volumeKg: 4000,
    newRecords: 1,
    durationMinutes: 50,
    ...over,
  }) as Workout

it('shows the workout and everything recorded', () => {
  expect(dayCard(day('DONE'), log(), [workout()])).toEqual({
    date,
    title: 'Upper A',
    detail: '12 sets · 4,000 kg · 1 new record · 50 min',
    mark: 'done',
    stats: [
      { label: 'Steps', value: '8,421' },
      { label: 'Sleep', value: '7 h 30 min' },
      { label: 'Energy', value: 'Very high' },
      { label: 'Calories eaten', value: '2,150 kcal' },
    ],
    missing: [],
  })
})

it('adds up two workouts, without a time when one has none', () => {
  const two = [workout(), workout({ id: 2, workoutType: 'CARDIO', sets: 3, volumeKg: 0, newRecords: 0 })]
  expect(dayCard(day('DONE'), null, two)).toMatchObject({
    title: 'Upper A + Cardio',
    detail: '15 sets · 4,000 kg · 1 new record · 1 h 40 min',
  })
  two[1]!.durationMinutes = null
  expect(dayCard(day('DONE'), null, two).detail).toBe('15 sets · 4,000 kg · 1 new record')
})

it('never calls a day trained when it was not', () => {
  const card = (status: DashboardDay['status'], type?: string | null) => {
    const { title, detail, mark } = dayCard(day(status, type), null, [])
    return [title, detail, mark]
  }
  expect(card('REST', 'REST')).toEqual(['Rest day', '', 'rest'])
  expect(card('TODAY')).toEqual(['Upper A', 'Planned for today', null])
  expect(card('MISSED')).toEqual(['Upper A', 'Missed', null])
  expect(card('NO_PLAN', null)).toEqual(['No workout', '', null])
})

it('leaves out what was not recorded, but keeps a zero', () => {
  const card = dayCard(day('REST', 'REST'), log({ steps: 0, energy: null, estimatedCalories: null }), [])
  expect(card.stats.map(({ label, value }) => [label, value])).toEqual([
    ['Steps', '0'],
    ['Sleep', '7 h 30 min'],
  ])
  expect(card.missing).toEqual(['energy', 'calories eaten'])
  expect(dayCard(day('REST', 'REST'), null, []).stats).toEqual([])
})

it('counts only finished training on that day', () => {
  const list = [
    workout(),
    workout({ id: 2, workoutType: 'REST' }),
    workout({ id: 3, status: 'MISSED' }),
    workout({ id: 4, date: '2026-01-06' }),
  ]
  expect(finishedOn(list, date).map(({ id }) => id)).toEqual([1])
})

it('moves the text away from a face', () => {
  const card = dayCard(day('DONE'), log(), [workout()])
  const box = coverCard(1080, 1920, [])
  const face = (y: number) => [{ x: 0.4, y, width: 0.2, height: 0.15 }]
  expect(daySide(card, box, face(0.7))).toBe('top')
  expect(daySide(card, box, face(0.15))).toBe('bottom')
  expect(daySide(card, box, [])).toBe('bottom')
})

it('gives every day a photo of its own, and prefers the one that exists', () => {
  const two = [workout(), workout({ id: 2 })]
  expect(photoIdFor(date, [], {})).toBe(date)
  expect(photoIdFor(date, two, {})).toBe('1')
  expect(photoIdFor(date, two, { '2': 'b', [date]: 'c' })).toBe('2')
  // Taken before the workout was finished.
  expect(photoIdFor(date, two, { [date]: 'c' })).toBe(date)
})
