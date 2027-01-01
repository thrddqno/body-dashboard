import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { DashboardDay, Habit, HabitDay, WeeklyAnalytics } from '../api/contracts'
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

const habit = (type: Habit['type'], status: Habit['status'], trend: Habit['trend'], days: HabitDay[] = []) => {
  const week = { from: '2026-01-08', to: '2026-01-14', status, daysWithData: 5, days }
  return { type, status, trend, current: week, previous: week }
}
const habits = [
  habit('LATE_BEDTIME', 'ACTIVE', 'NEW', [
    {
      date: '2026-01-14',
      sleepStart: '2026-01-14T00:30:00',
      targetBedtime: '2026-01-13T23:00:00',
      minutesOff: 90,
      lateReason: 'CODING',
    },
  ]),
  habit('IRREGULAR_WAKE', 'NOT_ENOUGH_DATA', 'UNKNOWN'),
  habit('LOW_STEPS', 'CLEAR', 'RESOLVED'),
  habit('MISSED_WORKOUTS', 'CLEAR', null),
]

function setup(before: WeeklyAnalytics) {
  vi.spyOn(api, 'dashboard').mockReturnValue(new Promise(() => undefined))
  vi.spyOn(api, 'weekly').mockImplementation((date) => Promise.resolve(date ? before : week('2026-01-12', 7.1, 8000)))
  vi.spyOn(api, 'sleepTiming').mockImplementation((range) =>
    Promise.resolve({
      ...range,
      nights: [
        {
          date: range.from,
          sleepStart: `${shiftDate(range.from, -1)}T23:30:00`,
          wakeTime: `${range.from}T06:00:00`,
          sleepMinutes: 380,
        },
        { date: range.to, sleepStart: null, wakeTime: `${range.to}T07:00:00`, sleepMinutes: null },
      ],
      averageWakeTime: '06:30:00',
      earliestWakeTime: '06:00:00',
      latestWakeTime: '07:00:00',
      nightsMissingTimes: 13,
    }),
  )
  vi.spyOn(api, 'habitTargets').mockResolvedValue([])
  vi.spyOn(api, 'habits').mockResolvedValue({ date: '2026-01-14', habits })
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

it('shows the wake times of the last 14 days', async () => {
  setup(week('2026-01-05', 6.8, 9000))
  expect(await screen.findByText('6:30 AM')).toBeVisible()
  expect(screen.getByText(/6:00 AM to 7:00 AM/)).toHaveTextContent('6:00 AM to 7:00 AM, 1 h apart')
  expect(screen.getByText('13 of 14')).toBeVisible()
  expect(api.sleepTiming).toHaveBeenCalledWith(
    { from: shiftDate(localDate(), -13), to: localDate() },
    expect.anything(),
  )
  await userEvent.click(screen.getByRole('button', { name: 'View chart data' }))
  expect(screen.getByRole('cell', { name: '11:30 PM' })).toBeVisible()
})

it('shows active habits with their evidence, and never calls missing data good or bad', async () => {
  setup(week('2026-01-05', 6.8, 9000))
  expect(await screen.findByRole('heading', { name: /Late bedtime/ })).toHaveTextContent('New')
  expect(screen.getByText('1 of 5 recorded nights were more than 1 h past your target.')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Show days for late bedtime' }))
  expect(screen.getByText('12:30 AM, target 11:00 PM (coding)')).toBeVisible()
  expect(screen.getByText('Resolved since the week before: low steps.')).toBeVisible()
  expect(screen.getByText('Not enough data to tell: irregular wake time.')).toBeVisible()
  expect(screen.getByRole('link', { name: /Set sleep and step targets/ })).toHaveAttribute('href', '/you/goals')
  expect(screen.queryByText(/missed workouts/i)).not.toBeInTheDocument()
})
