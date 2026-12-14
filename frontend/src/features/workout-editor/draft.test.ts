import { expect, it } from 'vitest'
import { scheduledStatus } from '../workouts'
import type { TrainingPlan, Workout } from '../../api/contracts'
import { initialExercises, newExercise, newSet, workoutPayload } from './draft'

const base = { date: '2026-12-10', type: 'UPPER_A', status: 'COMPLETED', notes: '' } as const

const plan = { workoutType: 'UPPER_A', exercises: [
  { name: 'Incline Dumbbell Press', sets: 3 }, { name: 'Cable Curl', sets: 2 },
] } as TrainingPlan
const emptyWorkout = { workoutType: 'UPPER_A', exercises: [] } as unknown as Workout

it('seeds an empty edit with temporary planned exercises and saves only entered sets', () => {
  const draft = initialExercises(plan, emptyWorkout)
  expect(draft.map(exercise => exercise.name)).toEqual(['Incline Dumbbell Press', 'Cable Curl'])
  expect(draft.every(exercise => exercise.seeded && exercise.sets.length === 1)).toBe(true)
  draft[0].name = 'Renamed suggestion'
  expect(workoutPayload({ ...base, exercises: draft }).body.exercises).toEqual([])
  draft[1].sets[0].load = '15'
  expect(Object.keys(workoutPayload({ ...base, exercises: draft }).errors)).toHaveLength(1)
  draft[1].sets[0].reps = '10'
  const result = workoutPayload({ ...base, exercises: draft })
  expect(result.errors).toEqual({})
  expect(result.body.exercises.map(exercise => exercise.exerciseName)).toEqual(['Cable Curl'])
})

it('preserves recorded exercises and sets, appending missing plan rows without name duplicates', () => {
  const workout = { ...emptyWorkout, exercises: [
    { exerciseName: 'Custom lift', sets: [] },
    { exerciseName: 'INCLINE-dumbbell press', sets: [{ weightKg: 20, reps: 8, rir: 2, warmup: false }] },
  ] } as Workout
  const draft = initialExercises(plan, workout)
  expect(draft.map(exercise => exercise.name)).toEqual(['Custom lift', 'INCLINE-dumbbell press', 'Cable Curl'])
  const result = workoutPayload({ ...base, exercises: draft })
  expect(result.body.exercises.map(exercise => exercise.exerciseName)).toEqual(['Custom lift', 'INCLINE-dumbbell press'])
  expect(result.body.exercises[1].sets[0]).toMatchObject({ weightKg: 20, reps: 8, rir: 2, warmup: false })
  expect(workout.exercises).toHaveLength(2)
})

it('does not seed rest workouts or missing plans', () => {
  expect(initialExercises(plan, { ...emptyWorkout, workoutType: 'REST' })).toEqual([])
  expect(initialExercises(null, emptyWorkout)).toEqual([])
})

it('copies load, reps, RIR and set type into a new independent row', () => {
  const original = { ...newSet(), load: '0', reps: '10', rir: '0', warmup: true }
  const copied = newSet(original)
  expect(copied.key).not.toBe(original.key)
  const exercise = { ...newExercise('Bodyweight row'), sets: [original, copied] }
  const { errors, body } = workoutPayload({ ...base, exercises: [exercise] })
  expect(errors).toEqual({})
  expect(body.exercises[0].sets).toEqual([
    { setNumber: 1, weightKg: 0, reps: 10, rir: 0, warmup: true },
    { setNumber: 2, weightKg: 0, reps: 10, rir: 0, warmup: true },
  ])
})

it('logs a rest day without exercises and leaves the training draft available', () => {
  const exercises = [newExercise('Incline press')]
  const { errors, body } = workoutPayload({ ...base, type: 'rest', exercises })
  expect(errors).toEqual({})
  expect(body).toMatchObject({ workoutType: 'REST', exercises: [] })
  expect(exercises).toHaveLength(1)
})

it('skips untouched scheduled rows and reports a partially entered set', () => {
  const blank = newExercise('Unlogged plan item', true)
  const entered = newExercise('Press', true)
  entered.sets[0].load = '20'
  const { body, errors } = workoutPayload({ ...base, exercises: [blank, entered] })
  expect(body.exercises.map(exercise => exercise.exerciseName)).toEqual(['Press'])
  expect(errors[`reps-${entered.sets[0].key}`]).toBe('Enter a value.')
})

it('shows an unlogged past training day as missed and distinguishes rest and missing plans', () => {
  const plan = { workoutType: 'UPPER_A' } as TrainingPlan
  expect(scheduledStatus('2026-12-07', base.date, plan, [])).toBe('Missed')
  expect(scheduledStatus(base.date, base.date, plan, [])).toBe('Today')
  expect(scheduledStatus('2026-12-11', base.date, plan, [])).toBe('Planned')
  expect(scheduledStatus('2026-12-09', base.date, { ...plan, workoutType: 'REST' }, [])).toBe('Rest')
  expect(scheduledStatus('2026-12-09', base.date, null, [])).toBe('No plan')
})
