import { expect, it } from 'vitest'
import { findExerciseGuidance, resolveGuidanceKey } from './exerciseGuidance'
import { guideModel } from './model'
import type { TrainingPlan } from '../../api/contracts'

it.each([
  ['Cable Rows (Seated)', 'seated cable row'],
  ['Cable Rows (Wide)', 'wide grip cable row'],
  ['Chest-supported row machine', 'chest supported row'],
  ['Incline Dumbbell Press (Machine)', 'incline chest press machine'],
  ['Triceps Pressdown', 'triceps pushdown'],
  ['Cable Curls', 'cable curl'],
  ['DB Lateral Raises', 'lateral raise'],
  ['Cable Lateral Raises', 'cable lateral raise'],
  ['Flat DB Bench Press', 'flat dumbbell bench press'],
  ['Hammer Curls', 'hammer curl'],
  ['Lat Pulldowns', 'lat pulldown'],
  ['  Machine  Chest Press  ', 'machine chest press'],
  ['INCLINE_DB/PRESS', 'incline dumbbell press'],
])('resolves the stored exercise name %s to %s', (name, key) => {
  expect(resolveGuidanceKey(name, new Set([key]))).toBe(key)
  expect(findExerciseGuidance(name)).not.toBeNull()
})

it.each([
  'Bulgarian Split Squat',
  'Calf Raise',
  'Face Pull',
  'Hip Thrust Machine',
  'Leg Curl',
  'Seated Leg Curl',
  'Leg Extension',
  'Leg Press',
  'Pallof Press',
  'Supported Split Squat',
  'Neutral-Grip Pulldown',
  'Seated Machine Shoulder Press',
  'Reverse Pec Deck',
  'Rope Pressdown',
])('provides complete form guidance for %s', (name) => {
  const guidance = findExerciseGuidance(name)
  expect(guidance?.muscles.length).toBeGreaterThan(0)
  expect(guidance?.setup.length).toBeGreaterThan(0)
  expect(guidance?.steps.length).toBeGreaterThan(0)
  expect(guidance?.avoid.length).toBeGreaterThan(0)
})

it('keeps equipment variants separate and unknown names empty', () => {
  expect(findExerciseGuidance('Incline DB Press')?.setup[0]).toContain('bench')
  expect(findExerciseGuidance('Incline Dumbbell Press (Machine)')?.setup[0]).toContain('seat')
  for (const name of ['', 'Unknown Exercise', 'constructor', '__proto__', 'toString']) {
    expect(findExerciseGuidance(name)).toBeNull()
  }
})

it('includes added guidance in the export model while preserving program prescriptions', () => {
  const plan = {
    title: 'Upper',
    date: '2026-12-13',
    workoutType: 'UPPER_A',
    subtitle: '',
    exercises: [
      { name: 'Cable Rows (Wide)', sets: 3, reps: '8-12', rir: '2', rest: '90s', notes: null, setPrescription: null },
    ],
  } as TrainingPlan
  const exercise = guideModel(plan).exercises[0]!
  expect(exercise.guidance?.steps[0]).toContain('elbows flared')
  expect(exercise.sets).toBe('3 sets')
  expect(exercise.plan).toEqual(['Reps: 8-12', 'RIR: 2', 'Rest: 90s'])
})

import { databaseExerciseNames } from './databaseExerciseNames'
it.each(databaseExerciseNames)('resolves database exercise %s', (name) => {
  expect(findExerciseGuidance(name), name).not.toBeNull()
})
