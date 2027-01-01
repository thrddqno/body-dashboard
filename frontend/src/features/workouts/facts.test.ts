import { expect, it } from 'vitest'
import type { Workout } from '../../api/contracts'
import { finishedUpTo, highestTotal, setsText } from './facts'

const workout = (id: number, date: string, volumeKg: number, values: Partial<Workout> = {}) =>
  ({ id, date, createdAt: `${date}T10:00`, status: 'COMPLETED', sets: 10, volumeKg, ...values }) as Workout

it('calls a total the highest only against earlier finished workouts', () => {
  const all = [
    workout(4, '2026-01-15', 900),
    workout(1, '2026-01-01', 500),
    workout(2, '2026-01-09', 9000, { status: 'MISSED' }),
    workout(3, '2026-01-10', 700),
    workout(5, '2026-01-16', 900),
  ]
  // A later, heavier workout does not take it away, and a goal in a missed one does not count.
  expect(highestTotal(all[3]!, all)).toBe(true)
  expect(highestTotal(all[1]!, all)).toBe(false)
  expect(highestTotal(all[4]!, all)).toBe(false)
  expect(finishedUpTo(all[0]!, all).map((item) => item.id)).toEqual([1, 3, 4])
})

it('says sets, reps and load in one line', () => {
  const sets = (...values: [number, number, boolean?][]) =>
    values.map(([weightKg, reps, warmup = false], id) => ({ id, setNumber: id + 1, weightKg, reps, rir: null, warmup }))
  expect(setsText(sets([175, 12], [175, 12], [175, 12]))).toBe('3 × 12 at 175 kg')
  expect(setsText(sets([48, 12], [48, 6], [29, 9]))).toBe('12 and 6 at 48 kg, then 9 at 29 kg')
  expect(setsText(sets([0, 10], [0, 8], [0, 7]))).toBe('10, 8 and 7')
  expect(setsText(sets([20, 15, true], [60, 8]))).toBe('8 at 60 kg, plus 1 warm-up set')
  expect(setsText([])).toBe('No sets')
})
