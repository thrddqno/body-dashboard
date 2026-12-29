import { describe, expect, it } from 'vitest'
import contract from '../../../backend/src/test/resources/contract/phone-rules.json'
import type { Dashboard, Workout, WorkoutSummary } from '../api/contracts'
import { dashboard, lastExercise, planFor, type Records, type StoredPlan } from './rules'

const records = {
  workouts: contract.workouts.map(({ key, ...workout }, index) => ({
    ...workout,
    id: key,
    createdAt: `2026-01-01T00:00:${String(index).padStart(2, '0')}`,
    updatedAt: '',
  })) as unknown as Workout[],
  dailyLogs: contract.dailyLogs.map((log) => ({ ...log, createdAt: '' })),
  bodyMetrics: contract.bodyMetrics.map((metric) => ({ ...metric, createdAt: '' })),
  plans: contract.plans,
} as unknown as Records
const goal = { stage1TargetKg: contract.activeTargetKg } as Dashboard['body']['goal']
const key = (workout: WorkoutSummary | null) => workout?.id ?? null

// The backend runs the same file in PhoneRulesContractTest.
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
  it.each(contract.lastExercises)('last $name before $before', (expected) => {
    const actual = lastExercise(records.workouts, expected.name, expected.before, expected.exclude)
    expect(actual?.workoutId ?? null).toBe(expected.workout)
    expect(actual?.sets.map((set) => set.weightKg) ?? []).toEqual(expected.weights)
  })
  it.each(contract.planLookups)('plan for $date and $workoutType', (expected) => {
    const plan = planFor(contract.plans as unknown as StoredPlan[], expected.date, expected.workoutType)
    expect(plan?.title ?? null).toBe(expected.title)
  })
})
