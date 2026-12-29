import type { PlanExercise, Workout } from '../../api/contracts'
import { normalizeExerciseName } from '../../utils/exercises'
import { exerciseFor, type CatalogExercise } from './catalog'
import { musclesOf } from './muscles'

export interface ExerciseItem {
  /** Your own name for it when you have used it, so its weights and records carry on. */
  name: string
  /** The name in the list, when it differs from yours. */
  listedAs?: string
  muscles: string[]
  helpers: string[]
  /** Null for bodyweight, undefined when it is not in the list. */
  equipment?: string | null
  yours: boolean
}

export const muscleGroups: Record<string, string[]> = {
  Chest: ['Upper chest', 'Chest'],
  Back: ['Upper back', 'Lats', 'Lower back'],
  Shoulders: ['Front delts', 'Side delts', 'Rear delts'],
  Biceps: ['Biceps'],
  Triceps: ['Triceps'],
  Forearms: ['Forearms'],
  Core: ['Core', 'Obliques'],
  Glutes: ['Glutes'],
  Quads: ['Quads'],
  Hamstrings: ['Hamstrings'],
  Calves: ['Calves', 'Shins'],
}

export const equipmentGroups = ['Bodyweight', 'Dumbbell', 'Barbell', 'Kettlebell', 'Cable', 'Machine', 'Bands', 'Other']

export function equipmentGroup(equipment: string | null) {
  if (!equipment) return 'Bodyweight'
  if (/^(barbell|ez_bar|trap_bar|plates)$/.test(equipment)) return 'Barbell'
  if (/_band$/.test(equipment)) return 'Bands'
  if (/machine|^(leg_press|leg_curl|leg_extension|hack_squat|pec_deck|glute_ham_developer)$/.test(equipment))
    return 'Machine'
  const name = equipmentName(equipment)
  return equipmentGroups.includes(name) ? name : 'Other'
}

export function equipmentName(equipment: string | null) {
  if (!equipment) return 'Bodyweight'
  const words = equipment.replaceAll('_', ' ').replace(/^ez /, 'EZ ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Exercises you have used come first, those in a routine before the latest ones. Then the rest, by name. */
export function exerciseItems(
  catalog: CatalogExercise[],
  routines: { exercises: PlanExercise[] }[],
  workouts: Workout[],
) {
  const names = [
    ...routines.flatMap((routine) => routine.exercises.map((exercise) => exercise.name)),
    ...[...workouts]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .flatMap((workout) => workout.exercises.map((exercise) => exercise.exerciseName)),
  ]
  const seen = new Set<string>()
  const items: ExerciseItem[] = []
  const add = (name: string, listed: CatalogExercise | undefined, yours: boolean) => {
    const key = listed?.id ?? normalizeExerciseName(name)
    if (seen.has(key)) return
    seen.add(key)
    const { main, helpers } = musclesOf(name) ?? { main: [], helpers: [] }
    const listedAs =
      listed && normalizeExerciseName(listed.name) !== normalizeExerciseName(name) ? listed.name : undefined
    items.push({ name, listedAs, muscles: main, helpers, equipment: listed?.equipment, yours })
  }
  for (const name of names) add(name, exerciseFor(name), true)
  for (const exercise of [...catalog].sort((a, b) => a.name.localeCompare(b.name))) add(exercise.name, exercise, false)
  return items
}

const spelledOut: Record<string, string> = {
  db: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
}

/** Every word must match the start of a word in the name, muscles or equipment. */
export function searchExercises(items: ExerciseItem[], query: string, muscle: string, equipment: string) {
  const plain = (text: string) =>
    ` ${text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b[a-z]+\b/g, (word) => spelledOut[word] ?? word)}`
  const words = plain(query).split(' ').filter(Boolean)
  return items.filter((item) => {
    if (muscle && !item.muscles.some((name) => muscleGroups[muscle]!.includes(name))) return false
    if (equipment && (item.equipment === undefined || equipmentGroup(item.equipment) !== equipment)) return false
    const text = plain(
      [
        item.name,
        item.listedAs,
        ...item.muscles,
        item.equipment === undefined ? '' : equipmentName(item.equipment),
      ].join(' '),
    )
    return words.every((word) => text.includes(` ${word}`))
  })
}
