import { QueryClient, queryOptions } from '@tanstack/react-query'
import { api, ApiError } from './client'
import type { DateRange } from './contracts'

export const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) => count < 1 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
        retryDelay: 400,
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  })

export const queries = {
  dashboard: () => queryOptions({ queryKey: ['dashboard'], queryFn: ({ signal }) => api.dashboard(signal) }),
  weekly: () => queryOptions({ queryKey: ['weekly'], queryFn: ({ signal }) => api.weekly(signal) }),
  plan: (date: string, type?: string) =>
    queryOptions({
      queryKey: ['plan', date, type],
      queryFn: ({ signal }) => api.plan(date, type, signal),
      retry: false,
    }),
  workouts: (range?: DateRange) =>
    queryOptions({
      queryKey: ['workouts', 'list', range],
      queryFn: ({ signal }) => api.workouts(range, signal),
    }),
  workoutPage: (page: number, size: number) =>
    queryOptions({
      queryKey: ['workouts', 'page', page, size],
      queryFn: ({ signal }) => api.workoutPage(page, size, signal),
    }),
  lastExercise: (name: string, before: string, excludeId?: number) =>
    queryOptions({
      queryKey: ['workouts', 'last-exercise', name.trim().toLowerCase(), before, excludeId],
      queryFn: ({ signal }) => api.lastExercise(name.trim(), before, excludeId, signal),
    }),
  workout: (id: string) =>
    queryOptions({
      queryKey: ['workouts', 'detail', id],
      queryFn: ({ signal }) => api.workout(id, signal),
    }),
  measurements: (range?: DateRange) =>
    queryOptions({
      queryKey: ['measurements', range],
      queryFn: ({ signal }) => api.measurements(range, signal),
    }),
  dailyLogs: (range: DateRange) =>
    queryOptions({
      queryKey: ['daily-logs', 'range', range],
      queryFn: ({ signal }) => api.dailyLogs(range, signal),
    }),
  dailyLog: (date: string) =>
    queryOptions({
      queryKey: ['daily-logs', 'day', date],
      queryFn: ({ signal }) => api.dailyLog(date, signal),
    }),
  analysis: () =>
    queryOptions({
      queryKey: ['analysis'],
      queryFn: ({ signal }) => api.latestAnalysis(signal),
    }),
}

/** Refresh everything derived from recorded data after a measurement, daily log, or workout is saved. */
export function invalidateRecordViews(cache: QueryClient, records: readonly unknown[]) {
  for (const queryKey of [records, ['dashboard'], ['weekly'], ['analysis']]) void cache.invalidateQueries({ queryKey })
}
