import { describe, expect, it } from 'vitest'
import type { LoggerExercise, WorkoutDraft } from '../features/workout-logger/draft'
import { liveWorkout } from './live'

const set = (weightKg: number, reps: number, warmup = false) => ({ weightKg, reps, rir: null, warmup })
const target = [set(50, 10), set(50, 10), set(50, 10)]
const exercise = (name: string, sets: LoggerExercise['sets'] = [], targets: LoggerExercise['targets'] = []) => ({
  name,
  plan: null,
  targets,
  sets,
})
const draft = (exercises: LoggerExercise[], current = 0): WorkoutDraft => ({
  id: '5f0c7a52-1a1f-4d1e-9f0e-0a3f5f2b7c11',
  date: '2026-01-05',
  type: 'UPPER_A',
  workout: null,
  notes: '',
  exercises,
  current,
})

describe('live workout', () => {
  it('starts at the first set', () => {
    expect(liveWorkout(draft([exercise('Lat Pulldown', [], target), exercise('Hammer Curl', [], target)]))).toEqual({
      title: 'Upper A',
      text: 'Set 1 of 3, Lat Pulldown',
      detail: '0 of 6 sets, 0 kg',
      total: 6,
      done: 0,
      startedAt: 0,
      figure: 'figures/lat-pulldown',
      path: '/workout/2026-01-05?type=UPPER_A',
    })
  })
  it('counts sets, warm-ups included like the logging screen, and adds up the weight', () => {
    const exercises = [exercise('Lat Pulldown', [set(20, 10, true), set(50, 10)], target), exercise('Curl', [], target)]
    expect(liveWorkout(draft(exercises))).toMatchObject({
      text: 'Set 3 of 3, Lat Pulldown',
      detail: '2 of 6 sets, 700 kg',
      done: 2,
    })
  })
  it('never passes the end when more sets are done than planned', () => {
    const live = liveWorkout(draft([exercise('Lat Pulldown', [...target, set(50, 8)], target)]))
    expect(live).toMatchObject({ text: '4 sets done, Lat Pulldown', done: 4, total: 4 })
  })
  it('shows no progress without a plan', () => {
    expect(liveWorkout(draft([exercise('Sled Push', [set(80, 1)])]))).toMatchObject({
      text: 'Set 2, Sled Push',
      detail: '1 set, 80 kg',
      total: 0,
      figure: undefined,
    })
  })
  it('shows a started workout before an exercise is chosen', () => {
    const live = liveWorkout({ ...draft([]), startedAt: '2026-01-05T10:00:00.000Z' })
    expect(live).toMatchObject({ text: 'No exercises yet', startedAt: Date.UTC(2026, 0, 5, 10), total: 0 })
  })
})

it('leaves room for the Finish button of the notification to add to the address', () => {
  expect(liveWorkout({ ...draft([]), type: '' }).path).toBe('/workout/2026-01-05?')
})
