import { queryOptions } from '@tanstack/react-query'
import { normalizeExerciseName } from '../../utils/exercises'
import { figures } from './figures'

/** An exercise from RepDB, as written by scripts/fetch-exercises.py. */
export interface CatalogExercise {
  id: string
  name: string
  /** Null for bodyweight. */
  equipment: string | null
  muscles: string[]
  helpers: string[]
  steps: string[]
  /** Has a start and an end position. The others show one held position. */
  moves: boolean
}

let byId = new Map<string, CatalogExercise>()
let byName = new Map<string, CatalogExercise>()

let loading: Promise<CatalogExercise[]> | undefined
/** Loads the list once. */
export const exercisesLoaded = () => (loading ??= loadExercises())

/** The list is not in the repository, so a build without it has none. Everything else still works. */
async function loadExercises(): Promise<CatalogExercise[]> {
  const list = await fetch('/exercises/repdb/exercises.json')
    .then((response) => response.json() as Promise<CatalogExercise[]>)
    .catch(() => [])
  byId = new Map(list.map((exercise) => [exercise.id, exercise]))
  byName = new Map(list.map((exercise) => [normalizeExerciseName(exercise.name), exercise]))
  return list
}

export const exercisesQuery = queryOptions({
  queryKey: ['exercise-catalog'],
  queryFn: exercisesLoaded,
  staleTime: Infinity,
  gcTime: Infinity,
})

/** Finds an exercise by the name in a workout or routine. Knows nothing until the list has loaded. */
export function exerciseFor(name: string): CatalogExercise | undefined {
  const key = normalizeExerciseName(name)
  return byId.get(figures[key] ?? '') ?? byName.get(key)
}

/** The drawing of an exercise, as a path below /exercises without its pose. */
export function figureFor(name: string): string | undefined {
  const own = figures[normalizeExerciseName(name)]
  if (own) return `figures/${own}`
  const exercise = exerciseFor(name)
  return exercise && `repdb/${exercise.id}`
}
