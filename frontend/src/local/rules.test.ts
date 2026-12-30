import { describe, expect, it } from 'vitest'
import contract from '../../../backend/src/test/resources/contract/phone-rules.json'
import type { DailyLog, Dashboard, Workout, WorkoutSummary } from '../api/contracts'
import {
  dashboard,
  fillHealth,
  heaviestSet,
  lastExercise,
  newRecords,
  numberInWeek,
  planFor,
  trainingDays,
  weekly,
  withTotals,
  workoutVolume,
  type Records,
} from './rules'

const records = {
  workouts: contract.workouts.map(({ key, ...workout }, index) => ({
    ...workout,
    id: key,
    createdAt: `2026-01-01T00:00:${String(index).padStart(2, '0')}`,
    updatedAt: '',
  })) as unknown as Workout[],
  dailyLogs: contract.dailyLogs.map((log) => ({ ...log, createdAt: '' })),
  bodyMetrics: contract.bodyMetrics.map((metric) => ({ ...metric, createdAt: '' })),
  routines: contract.routines,
  schedule: contract.schedule,
} as unknown as Records
const goal = { stage1TargetKg: contract.activeTargetKg } as Dashboard['body']['goal']
const key = (workout: WorkoutSummary | null) => workout?.id ?? null

// The backend runs the same file in PhoneRulesContractTest and SyncScenarios.
describe('rules shared with the backend', () => {
  it.each(contract.dashboards)('dashboard on $today', (expected) => {
    const actual = dashboard(records, goal, expected.today)
    expect({
      today: actual.today.date,
      currentWeightKg: actual.body.currentWeightKg,
      weightRemainingKg: actual.body.weightRemainingKg,
      latestWorkout: key(actual.training.latestWorkout),
      completedThisWeek: actual.training.completedThisWeek,
      missedThisWeek: actual.training.missedThisWeek,
      week: actual.week.map((day) => ({ ...day, session: key(day.session) })),
    }).toEqual(expected)
  })
  it.each(contract.weeks)('week of $today', ({ date, today, start, end, ...expected }) => {
    const { period, body, recovery, training } = weekly(records, date ?? today, today)
    expect(period).toEqual({ start, end })
    expect({ ...body, ...recovery, ...training }).toEqual(expected)
  })
  it.each(contract.weekCounts)('workouts done: $name', ({ name, today, workouts, ...expected }) => {
    const training = weekly({ ...records, workouts: workouts as unknown as Workout[] }, today, today).training
    expect(training, name).toEqual(expected)
  })
  it.each(contract.healthImports)('health $name', ({ imported, typed, reading, expected }) => {
    const date = '2026-01-20'
    let logs = imported ? fillHealth([], [{ date, ...imported }]) : []
    if (typed) {
      const importedFields = (['sleepMinutes', 'steps'] as const).filter((field) => imported?.[field] === typed[field])
      logs = [{ ...logs[0], date, ...typed, importedFields: imported ? importedFields : [] } as DailyLog]
    }
    const [log] = fillHealth(logs, [{ date, ...reading }])
    expect(
      log
        ? { steps: log.steps, sleepMinutes: log.sleepMinutes, importedFields: [...log.importedFields!].sort() }
        : null,
    ).toEqual(expected)
  })
  it.each(contract.lastExercises)('last $name before $before', (expected) => {
    const actual = lastExercise(records.workouts, expected.name, expected.before, expected.exclude)
    expect(actual?.workoutId ?? null).toBe(expected.workout)
    expect(actual?.sets.map((set) => set.weightKg) ?? []).toEqual(expected.weights)
  })
  it.each(contract.planLookups)('plan for $date and $workoutType', (expected) => {
    const plan = planFor(records, expected.date, expected.workoutType)
    expect(plan?.title ?? null).toBe(expected.title)
  })
  it.each(contract.trainingDays)('training days from $from', ({ from, to, days }) => {
    expect(trainingDays(records.workouts, from, to)).toEqual({ firstDate: '2024-02-29', days })
  })
  it.each(Object.entries(contract.volumes))('volume of %s', (id, expected) => {
    expect(workoutVolume(byKey(id))).toBe(expected)
  })
  it('new records and totals of every workout', () => {
    const totals = withTotals(records.workouts)
    expect(Object.fromEntries(totals.map((item) => [item.id, item.newRecords]))).toEqual(contract.newRecords)
    for (const item of totals) expect(item.newRecords).toBe(newRecords(records.workouts, item).length)
    expect(totals.find((item) => item.id === 'monday')).toMatchObject({ sets: 3, volumeKg: 1027.5 })
  })
  it.each(contract.heaviestSets)('heaviest $name', ({ workout, ...expected }) => {
    expect(heaviestSet(records.workouts, expected.name)).toEqual({ ...expected, workoutId: workout })
  })
})

const byKey = (id: string) => records.workouts.find((workout) => workout.id === id)!
const recordsOf = (id: string) => newRecords(records.workouts, byKey(id)).map((set) => `${set.weightKg}x${set.reps}`)

describe('new records', () => {
  it('compares with earlier workouts only', () => {
    expect(recordsOf('thursdayFirst')).toEqual(['55x8'])
    expect(recordsOf('thursdaySecond')).toEqual(['57.5x6'])
    expect(recordsOf('nextWeek')).toEqual(['60x8'])
  })
  it('does not count the first time an exercise is done', () => {
    expect(recordsOf('oldBench')).toEqual([])
    expect(recordsOf('sundayBefore')).toEqual([])
  })
  it('counts more reps at the same weight, but not a repeat', () => {
    const again = (reps: number) => {
      const best = byKey('nextWeek')
      const sets = [{ ...best.exercises[0]!.sets[0]!, reps }]
      return { ...best, id: 'again', date: '2026-01-20', exercises: [{ ...best.exercises[0]!, sets }] }
    }
    expect(newRecords(records.workouts, again(8))).toEqual([])
    expect(newRecords(records.workouts, again(9))).toHaveLength(1)
  })
  it('numbers completed workouts within their week', () => {
    expect(numberInWeek(records.workouts, byKey('monday'))).toBe(1)
    expect(numberInWeek(records.workouts, byKey('thursdaySecond'))).toBe(3)
  })
})
