import { beforeAll, expect, it, vi } from 'vitest'
import type { PlanExercise, Workout } from '../../api/contracts'
import { exerciseFor, exercisesLoaded, figureFor, type CatalogExercise } from './catalog'
import { muscleHeat, musclesOf } from './muscles'
import { exerciseItems, searchExercises } from './search'

const listed = (id: string, name: string, equipment: string | null, muscles: string[], helpers: string[] = []) =>
  ({ id, name, equipment, muscles, helpers, steps: [], moves: true }) satisfies CatalogExercise
const catalog = [
  listed('zercher-squat', 'Zercher Squat', 'barbell', ['quadriceps'], ['gluteus_maximus', 'gluteus_medius']),
  listed('incline-db-press', 'Incline Dumbbell Bench Press', 'dumbbell', ['pectoralis_major']),
  listed('push-up', 'Push-Up', null, ['pectoralis_major'], ['triceps_brachii']),
  listed('leg-press', 'Leg Press', 'leg_press', ['quadriceps']),
]
beforeAll(async () => {
  vi.stubGlobal('fetch', () => Promise.resolve({ json: () => Promise.resolve(catalog) }))
  await exercisesLoaded()
  vi.unstubAllGlobals()
})
const items = () =>
  exerciseItems(catalog, [{ exercises: [{ name: 'Incline DB Press' } as PlanExercise] }], [
    { date: '2026-01-01', exercises: [{ exerciseName: 'Incline Dumbbell Press' }, { exerciseName: 'Farmer carry' }] },
    { date: '2026-01-05', exercises: [{ exerciseName: 'leg press' }] },
  ] as Workout[])
const names = (query: string, muscle = '', equipment = '') =>
  searchExercises(items(), query, muscle, equipment).map((item) => item.name)

it('lists your own names first, once, and then the rest by name', () => {
  expect(names('')).toEqual(['Incline DB Press', 'leg press', 'Farmer carry', 'Push-Up', 'Zercher Squat'])
  expect(items()[0]).toMatchObject({ yours: true, listedAs: 'Incline Dumbbell Bench Press' })
})
it('finds an exercise by either name, by muscle and by equipment', () => {
  expect(names('dumbbell bench')).toEqual(['Incline DB Press'])
  expect(names('db inc')).toEqual(['Incline DB Press'])
  expect(names('push up')).toEqual(['Push-Up'])
  expect(names('', 'Quads')).toEqual(['leg press', 'Zercher Squat'])
  expect(names('', 'Quads', 'Machine')).toEqual(['leg press'])
  expect(names('', '', 'Bodyweight')).toEqual(['Push-Up'])
  expect(names('squat', 'Chest')).toEqual([])
})
it('finds the drawing and muscles of a listed name', () => {
  expect(figureFor('zercher squat')).toBe('repdb/zercher-squat')
  expect(exerciseFor('Farmer carry')).toBeUndefined()
  expect(musclesOf('Zercher Squat')).toEqual({ main: ['Quads'], helpers: ['Glutes'] })
  expect(muscleHeat([{ exerciseName: 'Zercher Squat', sets: [{ warmup: false }] }]).heat).toEqual({
    Quads: 1,
    Glutes: 0.5,
  })
})
