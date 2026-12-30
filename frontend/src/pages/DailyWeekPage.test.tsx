import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { DashboardDay, WeeklyAnalytics } from '../api/contracts'
import { localDate, shiftDate } from '../utils/format'
import { DailyWeekPage } from './DailyWeekPage'

afterEach(() => vi.restoreAllMocks())

const week = (start: string, averageSleepHours: number, averageSteps: number | null) =>
  ({
    period: { start, end: shiftDate(start, 6) },
    body: { latestWeightKg: null, weightChangeKg: null },
    recovery: { averageSleepHours, averageSteps, sleepDaysLogged: 2, stepsDaysLogged: 1 },
    training: { completedWorkouts: 0, missedWorkouts: 0, adherencePercentage: 50, extraWorkouts: 0 },
  }) as unknown as WeeklyAnalytics

function setup(before: WeeklyAnalytics) {
  vi.spyOn(api, 'dashboard').mockReturnValue(new Promise(() => undefined))
  vi.spyOn(api, 'weekly').mockImplementation((date) => Promise.resolve(date ? before : week('2026-01-12', 7.1, 8000)))
  vi.spyOn(api, 'days').mockResolvedValue([
    { date: shiftDate(localDate(), -1), sleepMinutes: 450, steps: 9100 } as DashboardDay,
  ])
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <DailyWeekPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('compares this week with last week in words', async () => {
  setup(week('2026-01-05', 6.8, 9000))
  expect(await screen.findByText('Up from 6.8 h last week')).toBeVisible()
  expect(screen.getByText('Down from 9,000 last week')).toBeVisible()
  expect(screen.getByText('Same as last week')).toBeVisible()
  expect(screen.getByText('Logged on 2 days')).toBeVisible()
})

it('compares nothing when an older server answers with this week again', async () => {
  setup(week('2026-01-12', 7.1, 8000))
  expect(await screen.findByText('Average sleep')).toBeVisible()
  await screen.findByRole('slider')
  expect(screen.queryByText(/last week$/)).not.toBeInTheDocument()
})

it('moves through the days with the keyboard and opens the chosen one', async () => {
  setup(week('2026-01-05', 6.8, 9000))
  const map = await screen.findByRole('slider', { name: 'Sleep by day' })
  expect(map).toHaveAttribute('aria-valuetext', expect.stringContaining('Nothing recorded'))
  map.focus()
  await userEvent.keyboard('{ArrowDown}{ArrowUp}')
  expect(map).toHaveAttribute('aria-valuetext', expect.stringContaining('7.5 h sleep, 9,100 steps'))
  expect(screen.getByRole('link', { name: 'Open day' })).toHaveAttribute('href', `/?date=${shiftDate(localDate(), -1)}`)
})
