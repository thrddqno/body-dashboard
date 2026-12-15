import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Dashboard, DashboardDay, TrainingPlan, WeeklyAnalytics } from '../api/contracts'
import { queries } from '../api/queries'
import { TodayPage } from './TodayPage'

afterEach(() => vi.restoreAllMocks())
beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
})

const day = (date: string, status: DashboardDay['status'], workoutType: string | null): DashboardDay => ({
  date,
  status,
  workoutType,
  plannedWorkoutType: workoutType,
  session: null,
  sleepMinutes: null,
  steps: null,
  estimatedCalories: null,
  weightKg: null,
})

const dashboard = {
  today: { date: '2026-12-16', dailyLog: null },
  body: {
    currentWeightKg: null,
    activeTargetKg: 104,
    weightRemainingKg: null,
    recentMetrics: [],
    goal: {
      baselineDate: '2026-01-01',
      baselineWeightKg: 115,
      stage1TargetKg: 104,
      stage2MinKg: 100,
      stage2MaxKg: 101,
      calorieTargetKcal: 2500,
      estimatedMaintenanceMinKcal: 3000,
      estimatedMaintenanceMaxKcal: 3300,
    },
  },
  training: { latestWorkout: null, completedThisWeek: 1, missedThisWeek: 1 },
  week: [
    day('2026-12-14', 'DONE', 'UPPER_A'),
    day('2026-12-15', 'MISSED', 'LOWER_A'),
    day('2026-12-16', 'TODAY', 'REST'),
    day('2026-12-17', 'REST', 'REST'),
    day('2026-12-18', 'REST', 'REST'),
    day('2026-12-19', 'PLANNED', 'UPPER_B'),
    day('2026-12-20', 'NO_PLAN', null),
  ],
} as unknown as Dashboard

it('renders the training week from the dashboard snapshot with a single plan request', async () => {
  const plan = vi
    .spyOn(api, 'plan')
    .mockResolvedValue({
      workoutType: 'REST',
      title: 'Rest day',
      exercises: [],
      warmup: [],
      guardrails: [],
      optional: [],
    } as unknown as TrainingPlan)
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  cache.setQueryData(queries.dashboard().queryKey, dashboard)
  cache.setQueryData(queries.weekly().queryKey, {
    period: { start: '2026-12-14', end: '2026-12-20' },
    body: { latestWeightKg: null, weightChangeKg: null },
    recovery: { averageSleepHours: 6.5, averageSteps: null, sleepDaysLogged: 3, stepsDaysLogged: 0 },
    training: { completedWorkouts: 1, missedWorkouts: 1, adherencePercentage: 50 },
    decision: { verdict: 'MAINTAIN', sufficientData: true, factors: [] },
  } satisfies WeeklyAnalytics)
  cache.setQueryData(queries.analysis().queryKey, null)
  cache.setQueryData(queries.workoutPage(0, 7).queryKey, {
    workouts: [],
    page: 0,
    pageSize: 7,
    totalElements: 0,
    totalPages: 0,
  })
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter>
        <TodayPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  const week = (await screen.findByRole('heading', { name: 'Training week' })).closest('section')!
  const days = within(week).getAllByRole('button')
  expect(days).toHaveLength(7)
  expect(days[0]).toHaveTextContent('Done')
  expect(days[1]).toHaveTextContent('Missed')
  expect(days[6]).toHaveTextContent('No session')
  expect(days[6]).toHaveTextContent('No plan')
  expect(await screen.findByRole('heading', { name: 'Rest day' })).toBeInTheDocument()
  expect(screen.getByText(/3\/7 days logged/)).toBeInTheDocument()
  expect(plan).toHaveBeenCalledTimes(1)
  expect(plan).toHaveBeenCalledWith('2026-12-16', 'REST', expect.any(AbortSignal))
})
