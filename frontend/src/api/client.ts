import type {
  Analysis, DailyLog, DailyLogInput, Dashboard, DateRange, Measurement, MeasurementInput,
  TrainingPlan, WeeklyAnalytics, Workout, WorkoutInput, WorkoutPage, WorkoutStatus,
} from './contracts'

const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(public status: number, message: string, public fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
  }
}

type RequestOptions = { signal?: AbortSignal; method?: 'POST' | 'PUT' | 'PATCH'; body?: unknown }

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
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
    const payload: { message?: unknown; fieldErrors?: Record<string, unknown> } | null =
      response.headers.get('content-type')?.includes('json') ? await response.json().catch(() => null) : null
    const fieldErrors = Object.fromEntries(
      Object.entries(payload?.fieldErrors ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    )
    const message = response.status >= 500 ? 'The server could not complete the request.'
      : typeof payload?.message === 'string' ? payload.message : `Request failed (${response.status}).`
    throw new ApiError(response.status, message, fieldErrors)
  }

  try {
    return await response.json() as T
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

export const api = {
  dashboard: (signal?: AbortSignal) => request<Dashboard>('/dashboard', { signal }),
  weekly: (signal?: AbortSignal) => request<WeeklyAnalytics>('/analytics/weekly', { signal }),
  plan: (date: string, type?: string, signal?: AbortSignal) => optional(request<TrainingPlan>(
    `/training-plans/${encodeURIComponent(date)}${query(type ? { workoutType: type } : undefined)}`, { signal },
  )),
  workouts: (range?: DateRange, signal?: AbortSignal) => request<Workout[]>(`/workouts${dateQuery(range)}`, { signal }),
  workoutPage: (page: number, size: number, signal?: AbortSignal) =>
    request<WorkoutPage>(`/workouts/page${query({ page: String(page), size: String(size) })}`, { signal }),
  workout: (id: string, signal?: AbortSignal) => optional(request<Workout>(`/workouts/${encodeURIComponent(id)}`, { signal })),
  createWorkout: (body: WorkoutInput) => request<Workout>('/workouts', { method: 'POST', body }),
  updateWorkout: (id: string, body: WorkoutInput) =>
    request<Workout>(`/workouts/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  updateStatus: (id: string, status: WorkoutStatus) =>
    request<Workout>(`/workouts/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),
  measurements: (range?: DateRange, signal?: AbortSignal) =>
    request<Measurement[]>(`/body-metrics${dateQuery(range)}`, { signal }),
  createMeasurement: (body: MeasurementInput) => request<Measurement>('/body-metrics', { method: 'POST', body }),
  dailyLogs: (range: DateRange, signal?: AbortSignal) => request<DailyLog[]>(`/daily-logs${dateQuery(range)}`, { signal }),
  dailyLog: (date: string, signal?: AbortSignal) => optional(request<DailyLog>(`/daily-logs/${encodeURIComponent(date)}`, { signal })),
  saveDailyLog: (date: string, body: DailyLogInput) =>
    request<DailyLog>(`/daily-logs/${encodeURIComponent(date)}`, { method: 'PUT', body }),
  latestAnalysis: (signal?: AbortSignal) => optional(request<Analysis>('/ai-analysis/weekly/latest', { signal })),
  generateAnalysis: () => request<Analysis>('/ai-analysis/weekly', { method: 'POST', body: {} }),
}
