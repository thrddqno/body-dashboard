import type { LastExercise, PlanExercise, TrainingPlan, Workout } from '../../api/contracts'
import { applyPlan, nextEntry, startDraft, targetSets, toWorkout, type LoggedSet, type LoggerExercise } from './draft'

const set = (weightKg: number, reps: number, rir: number | null = null, warmup = false): LoggedSet => ({
  weightKg,
  reps,
  rir,
  warmup,
})
const planned = (name: string, reps = '10–12') => ({ name, sets: 3, reps }) as PlanExercise
const plan = (...names: string[]) => ({ exercises: names.map((name) => planned(name)) }) as TrainingPlan
const last = (...sets: LoggedSet[]) => ({ sets }) as unknown as LastExercise
const exercise = (values: Partial<LoggerExercise> = {}): LoggerExercise => ({
  name: 'Row',
  plan: planned('Row'),
  targets: [],
  sets: [],
  ...values,
})

describe('nextEntry', () => {
  it('starts from the same set last time', () => {
    const entry = nextEntry(exercise({ sets: [set(40, 12)] }), last(set(40, 12, 3), set(42.5, 11, 1)))
    expect(entry).toEqual({ weightKg: 42.5, reps: 11, rir: 1, warmup: false })
  })
  it('keeps this session’s weight once it differs from last time', () => {
    expect(nextEntry(exercise({ sets: [set(45, 10)] }), last(set(40, 12), set(40, 11)))).toMatchObject({
      weightKg: 45,
      reps: 11,
    })
  })
  it('repeats the last set after the earlier session runs out', () => {
    expect(nextEntry(exercise({ sets: [set(45, 10, 2)] }), last(set(40, 12)))).toMatchObject({ weightKg: 45, reps: 10 })
  })
  it('never invents a weight without history', () => {
    expect(nextEntry(exercise(), null)).toEqual({ weightKg: null, reps: 10, rir: null, warmup: false })
    expect(nextEntry(exercise({ plan: planned('Row', 'as many as possible') }), null).reps).toBeNull()
  })
  it('prefers the goals of a planned workout', () => {
    expect(nextEntry(exercise({ targets: [set(50, 8)] }), last(set(40, 12)))).toMatchObject({ weightKg: 50, reps: 8 })
  })
})

it('changing the plan keeps logged and added exercises only', () => {
  const current = [
    exercise({ name: 'Row', sets: [set(40, 12)] }),
    exercise({ name: 'Curl', plan: planned('Curl') }),
    exercise({ name: 'Mine', plan: null }),
  ]
  expect(applyPlan(current, plan('Squat', 'row')).map((item) => item.name)).toEqual(['Row', 'Mine', 'Squat'])
})

it('saves only exercises with sets, numbered in order', () => {
  const draft = startDraft('2026-12-10', 'UPPER_B', plan('Press', 'Row'), null)
  draft.exercises[1]!.sets = [set(40, 12, 2), set(40, 11)]
  expect(toWorkout(draft)).toEqual({
    date: '2026-12-10',
    workoutType: 'UPPER_B',
    status: 'COMPLETED',
    notes: null,
    durationMinutes: null,
    exercises: [
      {
        exerciseName: 'Row',
        orderIndex: 1,
        sets: [
          { ...set(40, 12, 2), setNumber: 1 },
          { ...set(40, 11), setNumber: 2 },
        ],
      },
    ],
  })
})

it('treats sets in a planned record as goals, not as done', () => {
  const workout = {
    exercises: [{ exerciseName: 'Row', orderIndex: 1, sets: [{ ...set(50, 8), setNumber: 1, id: 1 }] }],
  } as unknown as Workout
  const draft = startDraft('2026-12-10', 'UPPER_B', plan('Row'), workout)
  expect(draft.exercises).toHaveLength(1)
  expect(draft.exercises[0]).toMatchObject({ targets: [set(50, 8)], sets: [], plan: { sets: 3 } })
  expect(toWorkout(draft).exercises).toEqual([])
})

it.each([
  ['3 sets', 3],
  ['2-3 sets', 3],
  ['1 set', 1],
  ['To failure', 0],
  [null, 0],
])('reads how many sets %s asks for', (setPrescription, count) => {
  const item = { ...planned('Row'), sets: null, setPrescription }
  expect(targetSets(exercise({ plan: item }))).toBe(count)
})
