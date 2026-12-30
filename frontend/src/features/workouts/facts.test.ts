import { expect, it } from 'vitest'
import type { Workout } from '../../api/contracts'
import { timeBefore } from './facts'

const workout = (id: number, date: string, values: Partial<Workout> = {}) =>
  ({ id, date, workoutType: 'UPPER_A', status: 'COMPLETED', sets: 10, ...values }) as Workout

it('finds the last finished workout of the same name', () => {
  const all = [
    workout(1, '2026-01-01'),
    workout(2, '2026-01-08', { workoutType: 'Upper A' }),
    workout(3, '2026-01-09', { status: 'MISSED' }),
    workout(4, '2026-01-10', { workoutType: 'LOWER_A' }),
    workout(5, '2026-01-11', { sets: 0 }),
    workout(6, '2026-01-15'),
    workout(7, '2026-01-20'),
  ]
  expect(timeBefore(all[5]!, all)?.id).toBe(2)
  expect(timeBefore(all[0]!, all)).toBeUndefined()
})
