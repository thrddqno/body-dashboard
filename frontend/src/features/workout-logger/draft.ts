import type { LastExercise, PlanExercise, SetInput, TrainingPlan, Workout, WorkoutInput } from '../../api/contracts'
import { normalizeExerciseName } from '../../utils/exercises'

export type LoggedSet = Omit<SetInput, 'setNumber'>
export type LoggerExercise = {
  name: string
  plan: PlanExercise | null
  /** Sets already written into a planned workout, for example by an assistant. They are goals, not results. */
  targets: LoggedSet[]
  sets: LoggedSet[]
}
/** A workout in progress. It becomes a record when finished. */
export type WorkoutDraft = {
  /** Becomes the record's ID in the app, so saving twice cannot create two workouts. */
  id: string
  date: string
  /** When Start was pressed. Missing on past days, and on drafts from before workouts were timed. */
  startedAt?: string
  type: string
  /** The planned workout being done, as it was when started. */
  workout: Workout | null
  notes: string
  exercises: LoggerExercise[]
  current: number
}
export type Entry = { weightKg: number | null; reps: number | null; rir: number | null; warmup: boolean }

const fromPlan = (plan: PlanExercise): LoggerExercise => ({ name: plan.name, plan, targets: [], sets: [] })

/** Keeps exercises that have sets, then adds the ones the plan lists. */
export function applyPlan(exercises: LoggerExercise[], plan: TrainingPlan | null): LoggerExercise[] {
  const planned = new Map((plan?.exercises ?? []).map((item) => [normalizeExerciseName(item.name), item]))
  const kept = exercises
    .filter((item) => item.sets.length || item.targets.length || !item.plan)
    .map((item) => ({ ...item, plan: planned.get(normalizeExerciseName(item.name)) ?? item.plan }))
  const names = new Set(kept.map((item) => normalizeExerciseName(item.name)))
  return [...kept, ...[...planned].filter(([name]) => !names.has(name)).map(([, item]) => fromPlan(item))]
}

export function startDraft(date: string, type: string, plan: TrainingPlan | null, workout: Workout | null) {
  const targets = (workout?.exercises ?? []).map((item) => ({
    name: item.exerciseName,
    plan: null,
    targets: item.sets.map(({ weightKg, reps, rir, warmup }) => ({ weightKg, reps, rir, warmup })),
    sets: [],
  }))
  return {
    id: crypto.randomUUID(),
    date,
    type,
    workout,
    notes: workout?.notes ?? '',
    exercises: applyPlan(targets, plan),
    current: 0,
  } satisfies WorkoutDraft
}

/** Adds exercises at the end and opens `current`. */
export const withExercises = (draft: WorkoutDraft, names: string[], current: number): WorkoutDraft => ({
  ...draft,
  exercises: [...draft.exercises, ...names.map((name) => ({ name, plan: null, targets: [], sets: [] }))],
  current,
})

export const loggedSets = (draft: WorkoutDraft) => draft.exercises.reduce((sum, item) => sum + item.sets.length, 0)
/** Plans give a number or a text such as "2-3 sets", which counts as 3. */
export const targetSets = ({ targets, plan }: LoggerExercise) =>
  targets.length || plan?.sets || Number(plan?.setPrescription?.match(/\d+(?=\s*sets?\b)/i)?.[0] ?? 0)

/** What the next set starts from: the same set last time, or this session's weight if it has moved away from that. */
export function nextEntry(exercise: LoggerExercise, last: LastExercise | null | undefined): Entry {
  const index = exercise.sets.length
  const reference = exercise.targets.length ? exercise.targets : (last?.sets ?? [])
  const previous = exercise.sets.at(-1)
  const same = reference[index]
  const from = same ?? previous ?? reference.at(-1)
  if (!from) {
    const reps = /^\s*(\d+)\s*(?:[–-]\s*\d+\s*)?$/.exec(exercise.plan?.reps ?? '')?.[1]
    return { weightKg: null, reps: reps ? Number(reps) : null, rir: null, warmup: false }
  }
  const before = reference[index - 1]
  const moved = previous && before && previous.weightKg !== before.weightKg
  return {
    weightKg: moved ? previous.weightKg : from.weightKg,
    reps: from.reps,
    rir: from.rir != null && from.rir <= 5 ? from.rir : null,
    warmup: same?.warmup ?? false,
  }
}

export const maxMinutes = 1440
/** Nobody trains for six hours, so the timer was left running and says nothing about the workout. */
export const forgotten = (startedAt: string) => Date.now() - Date.parse(startedAt) > 6 * 3_600_000
export const minutesSince = (startedAt: string) =>
  Math.min(maxMinutes, Math.max(1, Math.round((Date.now() - Date.parse(startedAt)) / 60_000)))

export function toWorkout(draft: WorkoutDraft, durationMinutes: number | null = null): WorkoutInput {
  return {
    date: draft.date,
    workoutType: draft.type,
    status: 'COMPLETED',
    notes: draft.notes.trim() || null,
    durationMinutes,
    exercises: draft.exercises
      .filter((item) => item.sets.length)
      .map((item, index) => ({
        exerciseName: item.name,
        orderIndex: index + 1,
        sets: item.sets.map((set, setIndex) => ({ ...set, setNumber: setIndex + 1 })),
      })),
  }
}
