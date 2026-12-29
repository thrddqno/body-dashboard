import { expect, it } from 'vitest'
import type { LastExercise } from '../../api/contracts'
import { planText, repRange, startingPlan, toReps } from './prescription'

const set = (reps: number, warmup = false) => ({ id: reps, setNumber: 1, weightKg: 50, reps, rir: null, warmup })

it('starts from last time, without warm-ups, or from 3 sets of 8 to 12', () => {
  expect(planText(startingPlan('Row', null))).toBe('3 sets of 8 to 12')
  const last = { sets: [set(15, true), set(10), set(8)] } as LastExercise
  expect(startingPlan('Row', last)).toMatchObject({ sets: 2, reps: '8-10' })
  expect(startingPlan('Row', { sets: [set(5)] } as LastExercise)).toMatchObject({ sets: 1, reps: '5' })
})
it('reads and checks a range of reps', () => {
  expect(repRange('8 – 12')).toEqual(['8', '12'])
  expect(repRange('5')).toEqual(['5', '5'])
  expect(repRange('10 per side')).toBeNull()
  expect(toReps('6', '')).toEqual({ reps: '6' })
  expect(toReps('6', '8')).toEqual({ reps: '6-8' })
  expect(toReps('8', '6').error).toBeTruthy()
  expect(toReps('', '6').error).toBeTruthy()
})
it('keeps the wording of a plan it cannot turn into numbers', () => {
  const plan = {
    ...startingPlan('Plank', null),
    sets: null,
    setPrescription: '2-3 sets',
    reps: '30 sec',
    rest: '1 min',
  }
  expect(planText(plan)).toBe('2-3 sets of 30 sec, 1 min rest')
})
