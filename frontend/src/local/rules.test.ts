import { describe, expect, it } from 'vitest'
import contract from '../../../backend/src/test/resources/contract/phone-rules.json'
import type {
  Activity,
  DailyLog,
  Dashboard,
  DayReason,
  HabitTargets,
  Measurement,
  Workout,
  WorkoutSummary,
} from '../api/contracts'
import { lateBedtime } from '../utils/sleep'
import {
  dashboard,
  dayTrends,
  fillHealth,
  heaviestSet,
  lastExercise,
  newRecords,
  numberInWeek,
  planFor,
  setDay,
  sleepTiming,
  trainingDays,
  usual,
  weekly,
  withTotals,
  workoutVolume,
  type HealthDay,
  type Records,
  type ScheduleChange,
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
  moves: [],
  missedReasons: [],
  activities: [],
} as unknown as Records
const goal = { stage1TargetKg: contract.activeTargetKg } as Dashboard['body']['goal']
const key = (workout: WorkoutSummary | null) => workout?.id ?? null

it('a schedule change also replaces ones that start later', () => {
  const schedule: ScheduleChange[] = [
    { dayOfWeek: 'TUESDAY', startsOn: '2027-01-03', routineId: 'ramp' },
    { dayOfWeek: 'TUESDAY', startsOn: '2027-01-17', routineId: 'full' },
  ]
  setDay(schedule, 'TUESDAY', 'other', '2027-01-06')
  expect(schedule.map(({ startsOn, routineId }) => [startsOn, routineId])).toEqual([
    ['2027-01-03', 'ramp'],
    ['2027-01-17', 'other'],
    ['2027-01-06', 'other'],
  ])
})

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
    }).toMatchObject(expected)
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
  it.each(contract.weekMoves)(
    'moves: $name',
    ({ name, today, moves, workouts, days: expected, missedReasons, activities, ...counts }) => {
      const moved = {
        ...records,
        moves,
        missedReasons: (missedReasons ?? []) as DayReason[],
        activities: (activities ?? []) as Activity[],
        workouts: workouts as unknown as Workout[],
      }
      const { week } = dashboard(moved, goal, today)
      expect(
        week.map(({ status, workoutType, movedTo, movedFrom, canMoveTo, missedReason, activities: done }) =>
          [
            `${status} ${workoutType}`,
            movedTo && `to ${movedTo}`,
            movedFrom && `from ${movedFrom}`,
            canMoveTo && `can ${canMoveTo}`,
            missedReason && `because ${missedReason}`,
            ...done.map((activity) => `and ${activity.name}`),
          ]
            .filter(Boolean)
            .join(' '),
        ),
        name,
      ).toEqual(expected)
      for (const day of week) {
        if (day.movedFrom) expect(planFor(moved, day.date)?.workoutType).toBe(day.workoutType)
        if (day.movedTo) expect(planFor(moved, day.date)?.type).toBe('rest')
      }
      expect(weekly(moved, today, today).training).toMatchObject(counts)
    },
  )
  it.each(contract.healthImports)('health $name', (item) => {
    const { imported, typed, reading, expected } = item as unknown as Record<string, Partial<DailyLog> | null>
    const date = '2026-01-20'
    const names = ['sleepMinutes', 'sleepStart', 'steps', 'wakeTime'] as const
    let logs = imported ? fillHealth([], [{ date, ...imported } as HealthDay]) : []
    if (typed) {
      const importedFields = names.filter((name) => imported?.[name] != null && imported[name] === typed[name])
      logs = [{ ...logs[0], date, ...typed, importedFields } as DailyLog]
    }
    const [log] = fillHealth(logs, [{ date, ...reading } as HealthDay])
    const blank = { sleepMinutes: null, sleepStart: null, steps: null, wakeTime: null }
    expect(
      log && {
        ...Object.fromEntries(names.map((name) => [name, log[name] ?? null])),
        importedFields: [...log.importedFields!].sort(),
      },
    ).toEqual(expected ? { ...blank, ...expected } : undefined)
  })
  it.each(contract.sleepTimings)('sleep timing of $name', ({ today, from, to, logs, expected }) => {
    const { nights, ...rest } = sleepTiming(logs as unknown as DailyLog[], from, to, today)
    expect({ ...rest, nights: nights.map((night) => night.date) }).toEqual({ from, to, ...expected })
  })
  it.each(contract.dayTrends)('trends: $name', ({ date, logs, metrics, expected, usual: before }) => {
    const dailyLogs = logs as unknown as DailyLog[]
    expect(dayTrends({ dailyLogs, bodyMetrics: metrics as unknown as Measurement[] }, date)).toEqual({
      date,
      ...expected,
    })
    expect(usual(dailyLogs, date)).toMatchObject(before)
  })
  it.each(contract.lateBedtimes)('late bedtime: $name', ({ date, targets, sleepStart, late }) => {
    expect(lateBedtime(targets as HabitTargets[], date, sleepStart)).toBe(late)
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
