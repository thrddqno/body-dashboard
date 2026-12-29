import { expect, it } from 'vitest'
import { databaseExerciseNames } from '../session-guide/databaseExerciseNames'
import { figureFor } from './catalog'

const files = import.meta.glob('/public/exercises/figures/*.webp')

it.each(databaseExerciseNames)('has both drawings for %s', (name) => {
  for (const pose of ['start', 'peak'])
    expect(files).toHaveProperty([`/public/exercises/${figureFor(name)}-${pose}.webp`])
})

it('shows nothing for an exercise it does not know', () => {
  expect(figureFor('Farmer carry')).toBeUndefined()
})
