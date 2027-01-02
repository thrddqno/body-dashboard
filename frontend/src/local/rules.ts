/**
 * The few backend calculations the phone needs offline. Each mirrors the Java method named above it, and both run the
 * cases in backend/src/test/resources/contract/phone-rules.json. Everything else is shown as last synced.
 */
import type {
  Activity,
  DailyLog,
  Dashboard,
  DashboardDay,
  DayReason,
  DayTrends,
  LastExercise,
  Measurement,
  Routine,
  SleepTiming,
  TrainingDays,
  TrainingPlan,
  UsualDay,
  Weekday,
  WeeklyAnalytics,
  Workout,
  WorkoutInput,
  WorkoutMove,
  WorkoutStatus,
  WorkoutSummary,
} from '../api/contracts'
import { weekdays } from '../api/contracts'
import { isRest, nameKey } from '../features/workouts/rest'
import { shiftDate } from '../utils/format'

/** What a weekday holds from a date until the next change. No routine means rest. */
export type ScheduleChange = { dayOfWeek: Weekday; startsOn: string; routineId: string | null }
export type Plans = { routines: Routine[]; schedule: ScheduleChange[]; moves: WorkoutMove[]; workouts: Workout[] }

export type Records = Plans & {
  dailyLogs: DailyLog[]
  bodyMetrics: Measurement[]
  missedReasons: DayReason[]
  /** One deleted here waits with its mark until the server has heard of it. */
  activities: (Activity & { deleted?: boolean })[]
}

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

/** WorkoutWeek.status */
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

/** WorkoutWeek.workoutType: recorded training, then the schedule, then any other record. */
const typeOn = (onDay: Workout[], scheduled: string | null) =>
  onDay.find((item) => !isRest(item.workoutType))?.workoutType ?? scheduled ?? onDay[0]?.workoutType ?? null

/** What a day held before its workout moved. */
export const typeToMove = (records: Plans, date: string) =>
  typeOn(
    records.workouts.filter((item) => item.date === date).sort(byDate),
    weeklyPlan(records, date)?.workoutType ?? null,
  )

/** DashboardService.getDays */
export function days(records: Records, start: string, end: string, today: string): DashboardDay[] {
  const result = statuses(records, start, end, today)
  const thisWeek = weekOf(today)
  if (start > thisWeek.end || end < thisWeek.start) return result
  // The whole week decides this, also when only a part of it was asked for.
  const week = statuses(records, thisWeek.start, thisWeek.end, today)
  const free = freeDay(records, week, today)
  const { open } = weekCounts(records, week)
  return result.map((day) => ({
    ...day,
    canMoveTo: day.movedFrom == null && open.includes(day.date) && isGymDay(records, day.date) ? free : null,
  }))
}

const isGymDay = (records: Plans, date: string) => weeklyPlan(records, date)?.type === 'workout'

/** WorkoutWeek.freeDay */
const freeDay = (records: Plans, week: DashboardDay[], today: string) =>
  week.find(
    ({ date, movedTo, movedFrom }) =>
      date > today &&
      weeklyPlan(records, date)?.type === 'rest' &&
      !movedTo &&
      !movedFrom &&
      !records.workouts.some((item) => item.date === date),
  )?.date ?? null

function statuses(records: Records, start: string, end: string, today: string): DashboardDay[] {
  const result: DashboardDay[] = []
  const moves = movesThatApply(records)
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const onDay = records.workouts.filter((item) => item.date === date).sort(byDate)
    const move = moves.find((item) => item.fromDate === date)
    const arrived = moves.find((item) => item.toDate === date)
    const scheduled = move ? 'REST' : (arrived?.workoutType ?? weeklyPlan(records, date)?.workoutType ?? null)
    const training = (status: WorkoutStatus) =>
      onDay.find((item) => !isRest(item.workoutType) && item.status === status)
    const planned = training('PLANNED')
    const session =
      training('COMPLETED') ?? training('MISSED') ?? planned ?? onDay.find((item) => isRest(item.workoutType))
    const log = records.dailyLogs.find((item) => item.date === date)
    const status = move ? 'MOVED' : dayStatus(date, today, scheduled, onDay)
    result.push({
      date,
      status,
      plannedWorkoutType: planned?.workoutType ?? scheduled,
      workoutType: move ? move.workoutType : typeOn(onDay, scheduled),
      session: session ? summary(session) : null,
      sleepMinutes: log?.sleepMinutes ?? null,
      steps: log?.steps ?? null,
      estimatedCalories: log?.estimatedCalories ?? null,
      weightKg: records.bodyMetrics.find((item) => item.date === date)?.weightKg ?? null,
      movedTo: move?.toDate ?? null,
      movedFrom: arrived?.fromDate ?? null,
      canMoveTo: null,
      missedReason:
        status === 'MISSED' ? (records.missedReasons.find((item) => item.date === date)?.reason ?? null) : null,
      activities: records.activities
        .filter((item) => item.date === date && !item.deleted)
        .sort((a, b) => compare(a.name, b.name) || compare(a.id, b.id)),
    })
  }
  return result
}

/** WorkoutWeek.count. A made-up day is in both `done` and `missed`, but not in `open`. */
function weekCounts(records: Records, week: DashboardDay[]) {
  const open: { date: string; routine: string }[] = []
  let [onTheirDay, missed, madeUp, extra] = [0, 0, 0, 0]
  const toDo = week.filter((day) => day.status === 'TODAY' || day.status === 'PLANNED').length
  for (const day of week) {
    if (day.status === 'MISSED') {
      missed++
      open.push({ date: day.date, routine: nameKey(day.workoutType ?? '') })
    }
    const finished = records.workouts
      .filter((item) => item.date === day.date && item.status === 'COMPLETED' && !isRest(item.workoutType))
      .map((item) => nameKey(item.workoutType))
    if (finished.length && day.plannedWorkoutType != null && !isRest(day.plannedWorkoutType)) {
      onTheirDay++
      finished.splice(Math.max(0, finished.indexOf(nameKey(day.plannedWorkoutType))), 1)
    }
    for (const routine of finished) {
      const missedDay = open.findIndex((item) => item.routine === routine)
      if (missedDay < 0) extra++
      else {
        open.splice(missedDay, 1)
        madeUp++
      }
    }
  }
  const due = onTheirDay + missed
  const done = onTheirDay + madeUp
  // Rounded in two steps, as on the server.
  const percentDone = due ? Math.round(Math.round((done * 10_000) / due) / 10) / 10 : null
  return { scheduled: due + toDo, done, missed, extra, percentDone, open: open.map((item) => item.date) }
}

/** DashboardService.getDashboard */
export function dashboard(records: Records, goal: Dashboard['body']['goal'], today: string): Dashboard {
  const { start, end } = weekOf(today)
  const week = days(records, start, end, today)
  const { done, missed } = weekCounts(records, week)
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
      completedThisWeek: done,
      missedThisWeek: missed,
    },
    week,
  }
}

/** WeeklyAnalyticsService.getWeekSummary, except the verdict. Rounded in two steps, as on the server. */
export function weekly(records: Records, date: string, today: string): Omit<WeeklyAnalytics, 'decision'> {
  const period = weekOf(date)
  const inWeek = <T extends { date: string }>(items: T[]) =>
    items.filter((item) => item.date >= period.start && item.date <= period.end)
  const logs = inWeek(records.dailyLogs)
  const recorded = (values: (number | null | undefined)[]) => values.filter((value) => value != null)
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  const sleep = recorded(logs.map((log) => log.sleepMinutes))
  const steps = recorded(logs.map((log) => log.steps))
  const weights = inWeek(records.bodyMetrics)
    .sort(byDate)
    .map((metric) => metric.weightKg)
  const { scheduled, done, missed, extra, percentDone } = weekCounts(
    records,
    days(records, period.start, period.end, today),
  )
  return {
    period,
    body: {
      latestWeightKg: weights.at(-1) ?? null,
      weightChangeKg: weights.length < 2 ? null : Math.round((weights.at(-1)! - weights[0]!) * 100) / 100,
    },
    recovery: {
      averageSleepHours: sleep.length ? Math.round(Math.round(average(sleep) * 100) / 600) / 10 : null,
      averageSteps: steps.length ? Math.round(average(steps)) : null,
      sleepDaysLogged: sleep.length,
      stepsDaysLogged: steps.length,
    },
    training: {
      scheduledWorkouts: scheduled,
      completedWorkouts: done,
      missedWorkouts: missed,
      adherencePercentage: percentDone,
      extraWorkouts: extra,
    },
  }
}

/** One day read from Health Connect. */
export type HealthDay = {
  date: string
  steps?: number
  sleepMinutes?: number
  sleepStart?: string
  wakeTime?: string
}
const healthLimits = { sleepMinutes: 1440, steps: 200_000 }

const shortestNight = 180
const toMinute = (time: string | undefined) => time && `${time.slice(0, 16)}:00`

/** SleepTimes.problem, for two times: how long the night was, or null when these cannot be one that ended that day. */
function nightMinutes(date: string, start: string, wake: string) {
  const minutes = (Date.parse(`${wake}Z`) - Date.parse(`${start}Z`)) / 60_000
  return wake.slice(0, 10) === date && minutes > 0 && minutes < 1440 ? minutes : null
}

/** SyncService.importHealth: fills what nobody typed. */
export function fillHealth(logs: DailyLog[], health: HealthDay[]): DailyLog[] {
  const result = [...logs]
  for (const day of health) {
    const index = result.findIndex((log) => log.date === day.date)
    const log = result[index]
    const free = (field: keyof HealthDay) => log?.[field] == null || log.importedFields?.includes(field)
    const values: Partial<DailyLog> = {}
    for (const field of ['sleepMinutes', 'steps'] as const) {
      const value = day[field]
      if (value != null && value > 0 && value <= healthLimits[field] && free(field) && value !== log?.[field])
        values[field] = value
    }
    const [start, wake] = [toMinute(day.sleepStart), toMinute(day.wakeTime)]
    if (start && wake && (nightMinutes(day.date, start, wake) ?? 0) >= shortestNight) {
      const sleepStart = free('sleepStart') ? start : log!.sleepStart!
      const wakeTime = free('wakeTime') ? wake : log!.wakeTime!
      // A typed time can contradict the other one from the band.
      if (nightMinutes(day.date, sleepStart, wakeTime) != null) {
        if (sleepStart !== log?.sleepStart) values.sleepStart = sleepStart
        if (wakeTime !== log?.wakeTime) values.wakeTime = wakeTime
      }
    }
    const fields = Object.keys(values)
    if (!fields.length) continue
    const filled = {
      ...(log ?? blankLog(day.date)),
      ...values,
      importedFields: [...new Set([...(log?.importedFields ?? []), ...fields])],
    }
    if (log) result[index] = filled
    else result.push(filled)
  }
  return result
}

const blankLog = (date: string): DailyLog => ({
  id: 0,
  date,
  sleepMinutes: null,
  steps: null,
  energy: null,
  painNotes: null,
  recoveryNotes: null,
  estimatedCalories: null,
  estimatedProteinGrams: null,
  sleepStart: null,
  wakeTime: null,
  lateReason: null,
  createdAt: `${date}T00:00:00`,
  updatedAt: `${date}T00:00:00`,
})

/** RecoveryAnalyticsService.sleepTiming */
export function sleepTiming(logs: DailyLog[], from: string, to: string, today: string): SleepTiming {
  const nights = logs
    .filter((log) => log.date >= from && log.date <= to && (log.sleepStart || log.wakeTime))
    .sort(byDate)
    .map(({ date, sleepStart = null, wakeTime = null, sleepMinutes }) => ({ date, sleepStart, wakeTime, sleepMinutes }))
  const wakes = nights.flatMap(({ wakeTime }) => (wakeTime ? [wakeTime.slice(11)] : [])).sort()
  const minutes = wakes.map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)))
  const average = Math.round(minutes.reduce((sum, value) => sum + value, 0) / minutes.length)
  const pad = (value: number) => String(value).padStart(2, '0')
  const last = to < today ? to : today
  const days = Math.max(0, (Date.parse(last) - Date.parse(from)) / 86_400_000 + 1)
  return {
    from,
    to,
    nights,
    averageWakeTime: minutes.length ? `${pad(Math.floor(average / 60))}:${pad(average % 60)}:00` : null,
    earliestWakeTime: wakes[0] ?? null,
    latestWakeTime: wakes.at(-1) ?? null,
    nightsMissingTimes:
      days - nights.filter((night) => night.sleepStart && night.wakeTime && night.date <= last).length,
  }
}

const roundedAverage = (values: (number | null | undefined)[], fewest = 1) => {
  const recorded = values.filter((value) => value != null)
  return recorded.length < fewest
    ? null
    : // Rounded in two steps, as on the server.
      Math.round(Math.round((recorded.reduce((sum, value) => sum + value, 0) * 100) / recorded.length) / 100)
}
const between = <T extends { date: string }>(items: T[], from: string, to: string) =>
  items.filter((item) => item.date >= from && item.date <= to)

/** RecoveryAnalyticsService.usual: the seven days before a day, when at least three of them have a value. */
export function usual(logs: DailyLog[], date: string): UsualDay {
  const [from, to] = [shiftDate(date, -7), shiftDate(date, -1)]
  const before = between(logs, from, to)
  return {
    from,
    to,
    sleepMinutes: roundedAverage(
      before.map((log) => log.sleepMinutes),
      3,
    ),
    steps: roundedAverage(
      before.map((log) => log.steps),
      3,
    ),
  }
}

/** DayTrendsService.trends */
export function dayTrends(
  { dailyLogs, bodyMetrics }: Pick<Records, 'dailyLogs' | 'bodyMetrics'>,
  date: string,
): DayTrends {
  const { start } = weekOf(date)
  const logOn = (day: string) => dailyLogs.find((log) => log.date === day)
  const daysTo = (from: string) =>
    Array.from({ length: (Date.parse(date) - Date.parse(from)) / 86_400_000 + 1 }, (_, index) => shiftDate(from, index))
  const averageOn = (day: string) => {
    const weights = between(bodyMetrics, shiftDate(day, -6), day).map((metric) => Math.round(metric.weightKg * 100))
    return weights.length
      ? Math.round(weights.reduce((sum, weight) => sum + weight, 0) / (weights.length * 10)) / 10
      : null
  }
  return {
    date,
    weight: {
      averageKg: averageOn(date),
      weekBeforeKg: averageOn(shiftDate(date, -7)),
      points: between(bodyMetrics, shiftDate(date, -20), date)
        .sort(byDate)
        .map((metric) => ({ date: metric.date, weightKg: metric.weightKg, averageKg: averageOn(metric.date) })),
    },
    nights: daysTo(shiftDate(date, -2)).map((day) => {
      const log = logOn(day)
      return {
        date: day,
        sleepStart: log?.sleepStart ?? null,
        wakeTime: log?.wakeTime ?? null,
        sleepMinutes: log?.sleepMinutes ?? null,
      }
    }),
    averageSleepMinutes: roundedAverage(between(dailyLogs, start, date).map((log) => log.sleepMinutes)),
    steps: {
      average: roundedAverage(between(dailyLogs, start, date).map((log) => log.steps)),
      weekBefore: roundedAverage(
        between(dailyLogs, shiftDate(start, -7), shiftDate(start, -1)).map((log) => log.steps),
      ),
      days: daysTo(start).map((day) => ({ date: day, steps: logOn(day)?.steps ?? null })),
    },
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

/** WorkoutService.toResponses: what each workout came to. Counts the same records as `newRecords`, in one pass. */
export function withTotals(workouts: Workout[]): Workout[] {
  const best = new Map<string, SetRecord>()
  const counts = new Map<Workout['id'], number>()
  for (const workout of training(workouts).sort(byDate))
    for (const name of new Set(workout.exercises.map((exercise) => exercise.exerciseName))) {
      const set = heaviestSet([workout], name)
      const before = best.get(name)
      if (!set || (before && !beats(set, before))) continue
      best.set(name, set)
      if (before) counts.set(workout.id, (counts.get(workout.id) ?? 0) + 1)
    }
  return workouts.map((workout) => ({
    ...workout,
    sets: workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0),
    volumeKg: workoutVolume(workout),
    newRecords: counts.get(workout.id) ?? 0,
  }))
}

/** Which completed workout of its week this is, counting from 1. */
export function numberInWeek(workouts: Workout[], workout: Workout) {
  const { start } = weekOf(workout.date)
  return training(workouts).filter((item) => item.date >= start && byDate(item, workout) <= 0).length
}

/** WorkoutAnalyticsService.trainingDays. Every logged set counts, as in the volume. */
export function trainingDays(workouts: Workout[], from: string, to: string): TrainingDays {
  const all = training(workouts).sort(byDate)
  const days: TrainingDays['days'] = []
  for (const workout of all) {
    if (workout.date < from || workout.date > to) continue
    if (days.at(-1)?.date !== workout.date) days.push({ date: workout.date, sets: 0, volumeKg: 0 })
    const day = days.at(-1)!
    day.sets += workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
    day.volumeKg = Math.round((day.volumeKg + workoutVolume(workout)) * 100) / 100
  }
  return { firstDate: all[0]?.date ?? null, days }
}

/** RoutineService.current: the last change for the weekday that started on or before the date. */
export const currentChange = (schedule: ScheduleChange[], day: Weekday, date: string) =>
  schedule
    .filter((change) => change.dayOfWeek === day && change.startsOn <= date)
    .sort((a, b) => compare(a.startsOn, b.startsOn))
    .at(-1)

/** RoutineService.setDay: starts today, so days that have passed keep what was planned for them. */
export function setDay(schedule: ScheduleChange[], day: Weekday, routineId: string | null, today: string) {
  const latest = currentChange(schedule, day, '9999-12-31')
  if (latest && latest.routineId === routineId) return
  // Changes that start later are replaced too, or they would undo this one.
  const replaced = schedule.filter((change) => change.dayOfWeek === day && change.startsOn >= today)
  for (const change of replaced) change.routineId = routineId
  if (!replaced.some((change) => change.startsOn === today))
    schedule.push({ dayOfWeek: day, startsOn: today, routineId })
}

function toPlan(date: string, routine?: Routine): TrainingPlan {
  const { title, subtitle, warmup, exercises, guardrails, optional } = routine ?? {
    title: 'Rest',
    subtitle: 'Recovery day',
    warmup: [],
    exercises: [],
    guardrails: ['This is an intentional rest day.'],
    optional: [],
  }
  return {
    date,
    dayOfWeek: dayOfWeek(date),
    workoutType: routine?.name ?? 'REST',
    type: routine && !isRest(routine.name) ? 'workout' : 'rest',
    title,
    subtitle,
    warmup,
    exercises,
    guardrails,
    optional,
  }
}

/** What the weekly schedule alone says. */
function weeklyPlan({ routines, schedule }: Pick<Plans, 'routines' | 'schedule'>, date: string): TrainingPlan | null {
  const change = currentChange(schedule, dayOfWeek(date), date)
  return change
    ? toPlan(
        date,
        routines.find((routine) => routine.id === change.routineId),
      )
    : null
}

/** TrainingPlanService.applies: the schedule wins, and so does doing the workout on its own day after all. */
const movesThatApply = (records: Plans) =>
  records.moves.filter(
    ({ fromDate, toDate }) =>
      isGymDay(records, fromDate) &&
      weeklyPlan(records, toDate)?.type === 'rest' &&
      !training(records.workouts).some((item) => item.date === fromDate),
  )

/** TrainingPlanService.afterMoves */
function scheduledOn(records: Plans, date: string): TrainingPlan | null {
  const moves = movesThatApply(records)
  if (moves.some((move) => move.fromDate === date)) return toPlan(date)
  const arrived = moves.find((move) => move.toDate === date)
  if (!arrived) return weeklyPlan(records, date)
  const routine = records.routines
    .filter((item) => nameKey(item.name) === nameKey(arrived.workoutType))
    .sort((a, b) => Number(a.archived) - Number(b.archived))[0]
  return routine ? toPlan(date, routine) : null
}

const retiredTypes = new Set(['push', 'pull', 'legs', 'upper', 'lower'])

/** TrainingPlanService.getForDate */
export function planFor(plans: Plans, date: string, workoutType?: string | null): TrainingPlan | null {
  const scheduled = scheduledOn(plans, date)
  if (!workoutType?.trim()) return scheduled
  const wanted = nameKey(workoutType)
  if (scheduled && nameKey(scheduled.workoutType) === wanted) return scheduled
  if (wanted === 'rest') return toPlan(date)
  const match = plans.routines.find((routine) => !routine.archived && nameKey(routine.name) === wanted)
  if (match) return toPlan(date, match)
  return retiredTypes.has(wanted) ? scheduled : null
}
