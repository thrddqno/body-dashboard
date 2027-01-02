import type {
  ExerciseInput,
  PlanExercise,
  TrainingPlan,
  Workout,
  WorkoutInput,
  WorkoutStatus,
} from '../../api/contracts'
import { normalizeExerciseName } from '../../utils/exercises'
import { isDate } from '../../utils/format'
import { fieldErrors, integerLimits, numberError, numberFrom } from '../../utils/validation'
import { isRest, nameKey } from '../workouts/rest'

export interface DraftSet {
  key: number
  load: string
  reps: string
  rir: string
  warmup: boolean
}
export interface DraftExercise {
  key: number
  name: string
  seeded: boolean
  edited?: boolean
  sets: DraftSet[]
  prescription?: PlanExercise
}

export function switchPlanExercises(current: DraftExercise[], plan: TrainingPlan | null): DraftExercise[] {
  const retained = current.filter((exercise) => !exercise.seeded || exercise.edited || exercise.sets.some(hasValues))
  const names = new Set(retained.map((exercise) => normalizeExerciseName(exercise.name)))
  const result = [...retained]
  for (const exercise of plan?.exercises ?? []) {
    const name = normalizeExerciseName(exercise.name)
    if (names.has(name)) continue
    result.push({ ...newExercise(exercise.name, true), prescription: exercise })
    names.add(name)
  }
  return result
}

let draftKey = 0

export function newSet(previous?: DraftSet): DraftSet {
  return { load: '', reps: '', rir: '', warmup: false, ...previous, key: ++draftKey }
}

export function newExercise(name = '', seeded = false): DraftExercise {
  return { key: ++draftKey, name, seeded, sets: [newSet()] }
}

export function initialExercises(plan: TrainingPlan | null, workout?: Workout): DraftExercise[] {
  const planned = isRest(plan?.workoutType) || isRest(workout?.workoutType) ? [] : (plan?.exercises ?? [])
  if (workout) {
    const existing: DraftExercise[] = workout.exercises.map((exercise) => ({
      key: ++draftKey,
      name: exercise.exerciseName,
      seeded: false,
      sets: exercise.sets.map((set) => ({
        key: ++draftKey,
        load: String(set.weightKg),
        reps: String(set.reps),
        rir: String(set.rir ?? ''),
        warmup: set.warmup,
      })),
    }))
    const names = new Set(existing.map((exercise) => normalizeExerciseName(exercise.name)))
    for (const exercise of planned) {
      const name = normalizeExerciseName(exercise.name)
      if (names.has(name)) continue
      existing.push({ ...newExercise(exercise.name, true), prescription: exercise })
      names.add(name)
    }
    return existing
  }
  return planned.map((exercise) => ({ ...newExercise(exercise.name, true), prescription: exercise }))
}

export function hasValues(set: DraftSet) {
  return set.load.trim() !== '' || set.reps.trim() !== '' || set.rir.trim() !== '' || set.warmup
}

export function validateSet(set: DraftSet) {
  return fieldErrors({
    load: numberError(set.load, { min: 0, max: 99999.99, decimals: 2, required: true }),
    reps: numberError(set.reps, { ...integerLimits, min: 1, required: true }),
    rir: numberError(set.rir, { min: 0, max: 10 }),
  })
}

export function workoutPayload({
  date,
  type,
  status,
  notes,
  exercises,
}: {
  date: string
  type: string
  status: WorkoutStatus
  notes: string
  exercises: DraftExercise[]
}): { errors: Record<string, string>; body: WorkoutInput } {
  const errors = fieldErrors({
    date: !isDate(date) ? 'Enter a valid date.' : undefined,
    type: !type.trim()
      ? 'Enter a workout type.'
      : type.trim().length > 100
        ? 'Use 100 characters or fewer.'
        : undefined,
    notes: notes.length > 4000 ? 'Use 4,000 characters or fewer.' : undefined,
  })
  const rest = isRest(type)
  const parsed: ExerciseInput[] = []
  for (const exercise of rest ? [] : exercises) {
    const sets = exercise.sets.filter(hasValues)
    if (exercise.seeded && sets.length === 0) continue
    const exerciseName = exercise.name.trim()
    if (!exerciseName || exerciseName.length > 255) {
      errors[`name-${exercise.key}`] = !exerciseName ? 'Enter an exercise name.' : 'Use 255 characters or fewer.'
    }
    parsed.push({
      exerciseName,
      orderIndex: parsed.length + 1,
      sets: sets.map((set, index) => {
        for (const [field, error] of Object.entries(validateSet(set))) errors[`${field}-${set.key}`] = error
        return {
          setNumber: index + 1,
          weightKg: Number(set.load),
          reps: Number(set.reps),
          rir: numberFrom(set.rir),
          warmup: set.warmup,
        }
      }),
    })
  }
  return {
    errors,
    body: {
      date,
      workoutType: nameKey(type) === 'rest' ? 'REST' : type.trim(),
      status,
      notes: notes.trim() || null,
      exercises: parsed,
    },
  }
}
