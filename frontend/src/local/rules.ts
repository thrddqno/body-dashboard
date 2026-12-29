/**
 * The few backend calculations the phone needs offline. Each mirrors the Java method named above it, and both run the
 * cases in backend/src/test/resources/contract/phone-rules.json. Everything else is shown as last synced.
 */
import type {
  DailyLog,
  Dashboard,
  DashboardDay,
  LastExercise,
  Measurement,
  TrainingPlan,
  Workout,
  WorkoutInput,
  WorkoutStatus,
  WorkoutSummary,
} from '../api/contracts'
import { isRest } from '../features/workouts/rest'
import { shiftDate } from '../utils/format'

/** A plan as synced: no date, and dayOfWeek is null when it is not scheduled. */
export type StoredPlan = Omit<TrainingPlan, 'date' | 'dayOfWeek'> & { date: null; dayOfWeek: string | null }

export type Records = {
  workouts: Workout[]
  dailyLogs: DailyLog[]
  bodyMetrics: Measurement[]
  plans: StoredPlan[]
}

const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
const weekdayIndex = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
const dayOfWeek = (date: string) => weekdays[weekdayIndex(date)]!

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
/** Oldest first. Reverse for the order lists are shown in. */
export const byDate = (a: { date: string; createdAt: string }, b: { date: string; createdAt: string }) =>
  compare(a.date, b.date) || compare(a.createdAt, b.createdAt)

/** WeekRange.containing */
export function weekOf(date: string) {
  const start = shiftDate(date, -weekdayIndex(date))
  return { start, end: shiftDate(start, 6) }
}

/** DashboardService.scheduledStatus */
function dayStatus(date: string, today: string, scheduled: string | null, records: Workout[]): DashboardDay['status'] {
  const has = (status: WorkoutStatus) => records.some((item) => !isRest(item.workoutType) && item.status === status)
  if (has('COMPLETED')) return 'DONE'
  if (has('MISSED')) return 'MISSED'
  if (!has('PLANNED')) {
    if (isRest(scheduled) || records.some((item) => isRest(item.workoutType))) return 'REST'
    if (scheduled == null) return 'NO_PLAN'
  }
  if (date < today) return 'MISSED'
  return date === today ? 'TODAY' : 'PLANNED'
}

function summary(workout: Workout): WorkoutSummary {
  const { id, date, workoutType, status, notes, createdAt, updatedAt } = workout
  return { id, date, workoutType, status, notes, createdAt, updatedAt }
}

/** DashboardService.getDays */
export function days(records: Records, start: string, end: string, today: string): DashboardDay[] {
  const result: DashboardDay[] = []
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const onDay = records.workouts.filter((item) => item.date === date).sort(byDate)
    const scheduled = records.plans.find((plan) => plan.dayOfWeek === dayOfWeek(date))?.workoutType ?? null
    const training = (status: WorkoutStatus) =>
      onDay.find((item) => !isRest(item.workoutType) && item.status === status)
    const planned = training('PLANNED')
    const session =
      training('COMPLETED') ?? training('MISSED') ?? planned ?? onDay.find((item) => isRest(item.workoutType))
    const log = records.dailyLogs.find((item) => item.date === date)
    result.push({
      date,
      status: dayStatus(date, today, scheduled, onDay),
      plannedWorkoutType: planned?.workoutType ?? scheduled,
      workoutType:
        onDay.find((item) => !isRest(item.workoutType))?.workoutType ?? scheduled ?? onDay[0]?.workoutType ?? null,
      session: session ? summary(session) : null,
      sleepMinutes: log?.sleepMinutes ?? null,
      steps: log?.steps ?? null,
      estimatedCalories: log?.estimatedCalories ?? null,
      weightKg: records.bodyMetrics.find((item) => item.date === date)?.weightKg ?? null,
    })
  }
  return result
}

/** DashboardService.getDashboard */
export function dashboard(records: Records, goal: Dashboard['body']['goal'], today: string): Dashboard {
  const { start, end } = weekOf(today)
  const thisWeek = records.workouts.filter(
    (item) => item.date >= start && item.date <= end && !isRest(item.workoutType),
  )
  const count = (status: WorkoutStatus) => thisWeek.filter((item) => item.status === status).length
  const recentMetrics = [...records.bodyMetrics].sort(byDate).reverse().slice(0, 30)
  const current = recentMetrics[0]?.weightKg ?? null
  const latest = [...records.workouts].sort(byDate).at(-1)
  return {
    today: { date: today, dailyLog: records.dailyLogs.find((item) => item.date === today) ?? null },
    body: {
      currentWeightKg: current,
      activeTargetKg: goal.stage1TargetKg,
      weightRemainingKg: current == null ? null : Math.max(0, Math.round((current - goal.stage1TargetKg) * 100) / 100),
      goal,
      recentMetrics,
    },
    training: {
      latestWorkout: latest ? summary(latest) : null,
      completedThisWeek: count('COMPLETED'),
      missedThisWeek: count('MISSED'),
    },
    week: days(records, start, end, today),
  }
}

/** WorkoutService.findLastExercise */
export function lastExercise(
  workouts: Workout[],
  name: string,
  before: string,
  excludeId?: string | null,
): LastExercise | null {
  const wanted = name.trim().toLowerCase()
  const earlier = workouts
    .filter((item) => item.status === 'COMPLETED' && item.date < before && String(item.id) !== excludeId)
    .sort(byDate)
    .reverse()
  for (const workout of earlier) {
    const match = [...workout.exercises]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .find((item) => item.exerciseName.trim().toLowerCase() === wanted && item.sets.length > 0)
    if (match) return { workoutId: workout.id, date: workout.date, sets: match.sets }
  }
  return null
}

const training = (workouts: Workout[]) =>
  workouts.filter((item) => item.status === 'COMPLETED' && !isRest(item.workoutType))

/** WorkoutAnalyticsService.workoutVolume, in kg */
export const workoutVolume = (workout: Pick<WorkoutInput, 'exercises'>) =>
  workout.exercises
    .flatMap((exercise) => exercise.sets)
    .reduce((sum, set) => sum + Math.round(set.weightKg * 100) * set.reps, 0) / 100

export type SetRecord = { workoutId: Workout['id']; name: string; weightKg: number; reps: number }
const beats = (a: SetRecord, b: SetRecord) => a.weightKg > b.weightKg || (a.weightKg === b.weightKg && a.reps > b.reps)

/** WorkoutAnalyticsService.highestWeight: the heaviest set, then the most reps. Names must match exactly. */
export function heaviestSet(workouts: Workout[], name: string): SetRecord | null {
  let best: SetRecord | null = null
  for (const workout of training(workouts))
    for (const exercise of workout.exercises)
      for (const { weightKg, reps } of exercise.exerciseName === name ? exercise.sets : []) {
        const set = { workoutId: workout.id, name, weightKg, reps }
        if (!best || beats(set, best)) best = set
      }
  return best
}

/** Best sets of this workout that beat every earlier one. Doing an exercise for the first time is not a record. */
export function newRecords(workouts: Workout[], workout: Workout): SetRecord[] {
  const earlier = workouts.filter((item) => item.id !== workout.id && byDate(item, workout) < 0)
  return [...new Set(workout.exercises.map((exercise) => exercise.exerciseName))].flatMap((name) => {
    const best = heaviestSet([workout], name)
    const before = heaviestSet(earlier, name)
    return best && before && beats(best, before) ? [best] : []
  })
}

/** Which completed workout of its week this is, counting from 1. */
export function numberInWeek(workouts: Workout[], workout: Workout) {
  const { start } = weekOf(workout.date)
  return training(workouts).filter((item) => item.date >= start && byDate(item, workout) <= 0).length
}

const retiredTypes = new Set(['PUSH', 'PULL', 'LEGS', 'UPPER', 'LOWER'])

/** TrainingPlanService.getForDate */
export function planFor(plans: StoredPlan[], date: string, workoutType?: string | null): TrainingPlan | null {
  const scheduled = plans.find((plan) => plan.dayOfWeek === dayOfWeek(date))
  const dated = (plan?: StoredPlan) => (plan ? { ...plan, date, dayOfWeek: dayOfWeek(date) } : null)
  const type = workoutType?.trim().toUpperCase()
  if (!type || scheduled?.workoutType === type) return dated(scheduled)
  const order = (plan: StoredPlan) => (plan.dayOfWeek ? weekdays.indexOf(plan.dayOfWeek) : weekdays.length)
  const [match] = plans.filter((plan) => plan.workoutType === type).sort((a, b) => order(a) - order(b))
  return dated(match ?? (retiredTypes.has(type) ? scheduled : undefined))
}
