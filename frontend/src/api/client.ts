import type {
  Activity,
  ActivityInput,
  Analysis,
  DailyLog,
  DailyLogInput,
  Dashboard,
  DayReason,
  MissedReason,
  DashboardDay,
  DateRange,
  DayTrends,
  Habits,
  HabitTargets,
  HabitTargetsInput,
  LastExercise,
  Measurement,
  MeasurementInput,
  Routine,
  RoutineInput,
  Schedule,
  SleepTiming,
  UsualDay,
  TrainingDays,
  TrainingPlan,
  WeeklyAnalytics,
  Workout,
  WorkoutId,
  WorkoutInput,
  WorkoutMove,
  WorkoutStatus,
} from './contracts'

/** True in the Android app, which answers requests from the phone's own database. */
export const isApp = import.meta.env.MODE === 'app'

const configuredApiBase: unknown = import.meta.env.VITE_API_BASE_URL
const apiBase = (typeof configuredApiBase === 'string' && configuredApiBase ? configuredApiBase : '/api').replace(
  /\/$/,
  '',
)

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type RequestOptions = {
  signal?: AbortSignal
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** What the form started from. Only the phone app uses it, to tell edits from fields that were left alone. */
  base?: unknown
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (isApp) {
    const { phoneRequest } = await import('../local/app')
    return (await phoneRequest(path, options.method ?? 'GET', options.body, options.base)) as T
  }

  const headers = new Headers({ Accept: 'application/json' })
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await fetch(apiBase + path, {
      method: options.method,
      headers,
      signal: options.signal,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(0, 'The server could not be reached. Check your connection and try again.')
  }

  if (!response.ok) {
    const raw: unknown = response.headers.get('content-type')?.includes('json')
      ? await response.json().catch(() => null)
      : null
    const payload = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
    const fields = payload?.fieldErrors
    const fieldErrors = Object.fromEntries(
      Object.entries(fields && typeof fields === 'object' ? fields : {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    )
    const message =
      response.status >= 500
        ? 'The server could not complete the request.'
        : typeof payload?.message === 'string'
          ? payload.message
          : `Request failed (${response.status}).`
    throw new ApiError(response.status, message, fieldErrors)
  }

  if (response.status === 204) return undefined as T
  try {
    return (await response.json()) as T
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(response.status, 'The server returned an unreadable response.')
  }
}

async function optional<T>(response: Promise<T>): Promise<T | null> {
  try {
    return await response
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

function query(params?: Record<string, string>) {
  return params ? `?${new URLSearchParams(params)}` : ''
}

function dateQuery(range?: DateRange) {
  return query(range && { from: range.from, to: range.to })
}

/** @param base what the form started from, so fields changed elsewhere since then are kept */
function changes(values: object, base: object | null): RequestOptions {
  return isApp ? { method: 'PUT', body: values, base } : { method: 'PATCH', body: { values, base } }
}

export const api = {
  dashboard: (signal?: AbortSignal) => apiRequest<Dashboard>('/dashboard', { signal }),
  days: (range: DateRange, signal?: AbortSignal) => apiRequest<DashboardDay[]>(`/days${dateQuery(range)}`, { signal }),
  /** @param date a day in the week, or this week without one */
  weekly: (date?: string, signal?: AbortSignal) =>
    apiRequest<WeeklyAnalytics>(`/analytics/weekly${query(date ? { date } : undefined)}`, { signal }),
  plan: (date: string, type?: string, signal?: AbortSignal) =>
    optional(
      apiRequest<TrainingPlan>(
        `/training-plans/${encodeURIComponent(date)}${query(type ? { workoutType: type } : undefined)}`,
        { signal },
      ),
    ),
  trainingDays: (range: DateRange, signal?: AbortSignal) =>
    apiRequest<TrainingDays>(`/analytics/training-days${dateQuery(range)}`, { signal }),
  /** Null on a phone whose server does not send them yet. */
  habits: (signal?: AbortSignal) => optional(apiRequest<Habits>('/habits', { signal })),
  habitTargets: (signal?: AbortSignal) => apiRequest<HabitTargets[]>('/habits/targets', { signal }),
  saveHabitTargets: (startsOn: string, body: HabitTargetsInput) =>
    apiRequest<HabitTargets>(`/habits/targets/${startsOn}`, { method: 'PUT', body }),
  usual: (date: string, signal?: AbortSignal) => apiRequest<UsualDay>(`/analytics/usual?date=${date}`, { signal }),
  trends: (date: string, signal?: AbortSignal) => apiRequest<DayTrends>(`/analytics/trends?date=${date}`, { signal }),
  sleepTiming: (range: DateRange, signal?: AbortSignal) =>
    apiRequest<SleepTiming>(`/analytics/sleep-timing${dateQuery(range)}`, { signal }),
  routines: (signal?: AbortSignal) => apiRequest<Routine[]>('/routines', { signal }),
  saveRoutine: (id: string, body: RoutineInput, base?: RoutineInput) =>
    apiRequest<Routine>(`/routines/${encodeURIComponent(id)}`, { method: 'PUT', body, base }),
  schedule: (signal?: AbortSignal) => apiRequest<Schedule>('/schedule', { signal }),
  saveSchedule: (body: Schedule) => apiRequest<Schedule>('/schedule', { method: 'PUT', body }),
  moveWorkout: (from: string, to: string) =>
    apiRequest<WorkoutMove>(`/workout-moves/${from}`, { method: 'PUT', body: { to } }),
  saveMissedReason: (date: string, reason: MissedReason | null) =>
    apiRequest<DayReason>(`/missed-reasons/${date}`, { method: 'PUT', body: { reason } }),
  /** The ID is made here, so saving again after a lost answer does not add a second one. */
  saveActivity: (id: string, body: ActivityInput) => apiRequest<Activity>(`/activities/${id}`, { method: 'PUT', body }),
  deleteActivity: (id: string) => apiRequest<void>(`/activities/${id}`, { method: 'DELETE' }),
  undoMove: (from: string) => apiRequest<void>(`/workout-moves/${from}`, { method: 'DELETE' }),
  workouts: (range?: DateRange, signal?: AbortSignal) =>
    apiRequest<Workout[]>(`/workouts${dateQuery(range)}`, { signal }),
  lastExercise: (name: string, before: string, excludeId?: WorkoutId, signal?: AbortSignal) =>
    optional(
      apiRequest<LastExercise>(
        `/workouts/last-exercise${query({ name, before, ...(excludeId == null ? {} : { excludeId: String(excludeId) }) })}`,
        { signal },
      ),
    ),
  workout: (id: string, signal?: AbortSignal) =>
    optional(apiRequest<Workout>(`/workouts/${encodeURIComponent(id)}`, { signal })),
  createWorkout: (body: WorkoutInput & { clientId?: string }) =>
    apiRequest<Workout>('/workouts', { method: 'POST', body }),
  updateWorkout: (id: string, body: WorkoutInput, base?: Workout) =>
    apiRequest<Workout>(`/workouts/${encodeURIComponent(id)}`, { method: 'PUT', body, base }),
  /** Changes a finished workout, which `updateWorkout` refuses. Its status stays. */
  correctWorkout: (id: string, values: WorkoutInput, base: Workout) =>
    apiRequest<Workout>(`/workouts/${encodeURIComponent(id)}/correction`, changes(values, base)),
  /** @param seen what is on screen. A version changed since then is refused with 409. */
  deleteWorkout: (seen: Workout) =>
    apiRequest<void>(`/workouts/${encodeURIComponent(seen.id)}`, { method: 'DELETE', body: seen }),
  updateStatus: (id: string, status: WorkoutStatus) =>
    apiRequest<Workout>(`/workouts/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),
  measurements: (range?: DateRange, signal?: AbortSignal) =>
    apiRequest<Measurement[]>(`/body-metrics${dateQuery(range)}`, { signal }),
  createMeasurement: (body: MeasurementInput) => apiRequest<Measurement>('/body-metrics', { method: 'POST', body }),
  correctMeasurement: (values: MeasurementInput, base: Measurement) =>
    apiRequest<Measurement>(`/body-metrics/${encodeURIComponent(base.id)}`, changes(values, base)),
  /** @param seen what is on screen. A version changed since then is refused with 409. */
  deleteMeasurement: (seen: Measurement) =>
    apiRequest<void>(`/body-metrics/${encodeURIComponent(seen.id)}`, { method: 'DELETE', body: seen }),
  dailyLogs: (range: DateRange, signal?: AbortSignal) =>
    apiRequest<DailyLog[]>(`/daily-logs${dateQuery(range)}`, { signal }),
  dailyLog: (date: string, signal?: AbortSignal) =>
    optional(apiRequest<DailyLog>(`/daily-logs/${encodeURIComponent(date)}`, { signal })),
  saveDailyLog: (date: string, values: DailyLogInput, base: DailyLogInput | null) =>
    apiRequest<DailyLog>(`/daily-logs/${encodeURIComponent(date)}`, changes(values, base)),
  latestAnalysis: (signal?: AbortSignal) => optional(apiRequest<Analysis>('/ai-analysis/weekly/latest', { signal })),
  generateAnalysis: () => apiRequest<Analysis>('/ai-analysis/weekly', { method: 'POST', body: {} }),
}
