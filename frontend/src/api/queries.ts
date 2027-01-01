import { QueryClient, queryOptions } from '@tanstack/react-query'
import { api, ApiError, isApp } from './client'
import type { DateRange, WorkoutId } from './contracts'
import { loadHistory } from '../features/workouts/history'

export const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // The phone app reads its own database, so being offline must not pause it.
        networkMode: isApp ? 'always' : 'online',
        staleTime: 30_000,
        retry: (count, error) => count < 1 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
        retryDelay: 400,
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  })

export const queryKeys = {
  dashboard: ['dashboard'] as const,
  days: ['days'] as const,
  weekly: ['weekly'] as const,
  workouts: ['workouts'] as const,
  measurements: ['measurements'] as const,
  dailyLogs: ['daily-logs'] as const,
  analysis: ['analysis'] as const,
  plan: (date: string, type?: string) => ['plan', date, type] as const,
  workoutList: (range?: DateRange) => ['workouts', 'list', range] as const,
  lastExercise: (name: string, before: string, excludeId?: WorkoutId) =>
    ['workouts', 'last-exercise', name.trim().toLowerCase(), before, excludeId] as const,
  workout: (id: string) => ['workouts', 'detail', id] as const,
  measurementList: (range?: DateRange) => ['measurements', range] as const,
  dailyLogRange: (range: DateRange) => ['daily-logs', 'range', range] as const,
  /** Under the weekly numbers, because every record that changes those can change a habit. */
  habits: ['weekly', 'habits'] as const,
  habitTargets: ['habit-targets'] as const,
  /** Within the ranges, so it refreshes with them. */
  sleepTiming: (range: DateRange) => ['daily-logs', 'range', 'sleep-timing', range] as const,
  usual: (date: string) => ['daily-logs', 'range', 'usual', date] as const,
  /** Under the weekly numbers, because weigh-ins, sleep and steps all change it. */
  trends: (date: string) => ['weekly', 'trends', date] as const,
  dailyLog: (date: string) => ['daily-logs', 'day', date] as const,
  generateAnalysis: ['analysis', 'generate'] as const,
  trainingDays: (range: DateRange) => ['workouts', 'training-days', range] as const,
  routines: ['routines'] as const,
  schedule: ['schedule'] as const,
  settings: ['settings', 'ai'] as const,
  connectorStatus: ['settings', 'ai', 'status'] as const,
}

export const queries = {
  dashboard: () => queryOptions({ queryKey: queryKeys.dashboard, queryFn: ({ signal }) => api.dashboard(signal) }),
  days: (range: DateRange) =>
    queryOptions({
      queryKey: [...queryKeys.days, range] as const,
      queryFn: ({ signal }) => api.days(range, signal),
    }),
  weekly: (date?: string) =>
    queryOptions({
      queryKey: [...queryKeys.weekly, date] as const,
      queryFn: ({ signal }) => api.weekly(date, signal),
    }),
  plan: (date: string, type?: string) =>
    queryOptions({
      queryKey: queryKeys.plan(date, type),
      queryFn: ({ signal }) => api.plan(date, type, signal),
      retry: false,
    }),
  trainingDays: (range: DateRange) =>
    queryOptions({
      queryKey: queryKeys.trainingDays(range),
      queryFn: ({ signal }) => api.trainingDays(range, signal),
    }),
  routines: () => queryOptions({ queryKey: queryKeys.routines, queryFn: ({ signal }) => api.routines(signal) }),
  schedule: () => queryOptions({ queryKey: queryKeys.schedule, queryFn: ({ signal }) => api.schedule(signal) }),
  workouts: (range?: DateRange) =>
    queryOptions({
      queryKey: queryKeys.workoutList(range),
      queryFn: ({ signal }) => api.workouts(range, signal),
    }),
  /** Under the days, because everything that changes a day can change what was missed. */
  history: (today: string) =>
    queryOptions({
      queryKey: [...queryKeys.days, 'history', today] as const,
      queryFn: ({ signal }) => loadHistory(today, signal),
    }),
  lastExercise: (name: string, before: string, excludeId?: WorkoutId) =>
    queryOptions({
      queryKey: queryKeys.lastExercise(name, before, excludeId),
      queryFn: ({ signal }) => api.lastExercise(name.trim(), before, excludeId, signal),
    }),
  workout: (id: string) =>
    queryOptions({
      queryKey: queryKeys.workout(id),
      queryFn: ({ signal }) => api.workout(id, signal),
    }),
  measurements: (range?: DateRange) =>
    queryOptions({
      queryKey: queryKeys.measurementList(range),
      queryFn: ({ signal }) => api.measurements(range, signal),
    }),
  dailyLogs: (range: DateRange) =>
    queryOptions({
      queryKey: queryKeys.dailyLogRange(range),
      queryFn: ({ signal }) => api.dailyLogs(range, signal),
    }),
  habits: () => queryOptions({ queryKey: queryKeys.habits, queryFn: ({ signal }) => api.habits(signal) }),
  habitTargets: () =>
    queryOptions({ queryKey: queryKeys.habitTargets, queryFn: ({ signal }) => api.habitTargets(signal) }),
  sleepTiming: (range: DateRange) =>
    queryOptions({
      queryKey: queryKeys.sleepTiming(range),
      queryFn: ({ signal }) => api.sleepTiming(range, signal),
    }),
  usual: (date: string) =>
    queryOptions({ queryKey: queryKeys.usual(date), queryFn: ({ signal }) => api.usual(date, signal) }),
  trends: (date: string) =>
    queryOptions({ queryKey: queryKeys.trends(date), queryFn: ({ signal }) => api.trends(date, signal) }),
  dailyLog: (date: string) =>
    queryOptions({
      queryKey: queryKeys.dailyLog(date),
      queryFn: ({ signal }) => api.dailyLog(date, signal),
    }),
  analysis: () =>
    queryOptions({
      queryKey: queryKeys.analysis,
      queryFn: ({ signal }) => api.latestAnalysis(signal),
    }),
}

/** Refresh everything that shows a routine or the week. */
export function invalidatePlans(cache: QueryClient) {
  for (const queryKey of [queryKeys.routines, queryKeys.schedule, ['plan'], queryKeys.dashboard, queryKeys.days])
    void cache.invalidateQueries({ queryKey })
}

/** Refresh everything that shows on which day a workout is. Settles once the screen has the new days. */
export function invalidateMoves(cache: QueryClient) {
  return Promise.all(
    [['plan'], queryKeys.dashboard, queryKeys.days, queryKeys.weekly].map((queryKey) =>
      cache.invalidateQueries({ queryKey }),
    ),
  )
}

/** Refresh what the days themselves say, such as a reason or an activity. Settles once the screen has it. */
export function invalidateDays(cache: QueryClient) {
  void cache.invalidateQueries({ queryKey: queryKeys.analysis })
  return Promise.all([queryKeys.days, queryKeys.dashboard].map((queryKey) => cache.invalidateQueries({ queryKey })))
}

/** Refresh everything derived from recorded data after a measurement, daily log, or workout is saved. */
export function invalidateRecordViews(cache: QueryClient, records: readonly unknown[]) {
  for (const queryKey of [records, queryKeys.dashboard, queryKeys.days, queryKeys.weekly, queryKeys.analysis])
    void cache.invalidateQueries({ queryKey })
}
