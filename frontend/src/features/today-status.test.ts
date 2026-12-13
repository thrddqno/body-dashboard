import { expect, it } from 'vitest'
import type { WorkoutSummary } from '../api/contracts'
import { scheduledStatus } from './workouts'
it.each([
  ['2026-12-12', 'LOWER_A', 'Missed'],
  ['2026-12-14', 'LOWER_A', 'Planned'],
  ['2026-12-13', 'LOWER_A', 'Today'],
  ['2026-12-12', 'REST', 'Rest'],
])('labels %s %s as %s', (date, workoutType, expected) => {
  expect(scheduledStatus(date, '2026-12-13', null, [{ workoutType, status: 'PLANNED' } as WorkoutSummary])).toBe(expected)
})
