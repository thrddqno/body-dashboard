import { expect, it } from 'vitest'
import { exerciseImages } from './exerciseImages'
import { normalizeExercise } from './exerciseGuidance'

const localImages = import.meta.glob('/public/exercises/photos/*.jpg')

const databaseNames = [
  'Bulgarian Split Squat',
  'Cable Curl',
  'Cable Curls',
  'Cable Lateral Raises',
  'Cable Rows (Seated)',
  'Cable Rows (Wide)',
  'Calf Raise',
  'Chest-Supported Row',
  'Chest-supported row machine',
  'DB Lateral Raises',
  'Face pull',
  'Flat DB Bench Press',
  'Hammer Curls',
  'Hip Thrust Machine',
  'Incline DB Press',
  'Incline Dumbbell Press',
  'Incline Dumbbell Press (Machine)',
  'Lat Pulldown',
  'Lat Pulldowns',
  'Lateral Raise',
  'Leg Curl',
  'Leg Extension',
  'Leg Press',
  'Machine  Chest Press',
  'Machine Chest Press',
  'Neutral-Grip Pulldown',
  'Pallof Press',
  'Reverse Pec Deck',
  'Rope Pressdown',
  'Seated Cable Row',
  'Seated Leg Curl',
  'Seated Machine Shoulder Press',
  'Supported Split Squat',
  'Triceps Pressdown',
  'Triceps Pushdown',
]

it.each(databaseNames)('bundles a distinct start/end reference for %s', (name) => {
  const illustration = exerciseImages[normalizeExercise(name)]!
  expect(illustration).toBeDefined()
  expect(illustration.start).not.toBe(illustration.end)
  for (const image of [illustration.start, illustration.end]) {
    expect(localImages).toHaveProperty('/public' + image)
  }
})

it('keeps equipment and grip variants separate and discloses the supported stance approximation', () => {
  const imageFor = (name: string) => exerciseImages[normalizeExercise(name)]!
  expect(imageFor('Incline DB Press')).toEqual(imageFor('Incline Dumbbell Press'))
  expect(imageFor('Cable Rows (Wide)').start).not.toBe(imageFor('Cable Rows (Seated)').start)
  expect(imageFor('Incline Dumbbell Press (Machine)').start).not.toBe(imageFor('Incline DB Press').start)
  expect(imageFor('Supported Split Squat').note).toContain('hand support is not shown')
})
