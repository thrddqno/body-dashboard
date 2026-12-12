import { expect, it } from 'vitest'
import { scheduledStatus } from '../workouts'
import type { TrainingPlan } from '../../api/contracts'
import { newExercise, newSet, workoutPayload } from './draft'

const base = { date: '2026-12-10', type: 'UPPER_A', status: 'COMPLETED', notes: '' } as const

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
