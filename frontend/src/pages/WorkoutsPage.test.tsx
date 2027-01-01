import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Dashboard, DashboardDay, Workout } from '../api/contracts'
import { WorkoutsPage } from './WorkoutsPage'

beforeEach(() => void vi.setSystemTime('2027-01-01T12:00:00'))
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const workout = (id: number, date: string, workoutType: string, status: Workout['status'] = 'COMPLETED') =>
  ({
    id,
    date,
    workoutType,
    status,
    sets: status === 'COMPLETED' && workoutType !== 'REST' ? 3 : 0,
    volumeKg: 100,
    newRecords: 0,
    exercises: [],
  }) as unknown as Workout

function setup(workouts: Workout[], days: Partial<DashboardDay>[] = [], url = '/training/history') {
  vi.spyOn(api, 'dashboard').mockResolvedValue({ today: { date: '2027-01-01' } } as Dashboard)
  vi.spyOn(api, 'routines').mockResolvedValue([])
  vi.spyOn(api, 'workouts').mockResolvedValue(workouts)
  const spy = vi
    .spyOn(api, 'days')
    .mockImplementation(({ from, to }) =>
      Promise.resolve(days.filter((day) => day.date! >= from && day.date! <= to) as DashboardDay[]),
    )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <WorkoutsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return spy
}

const rows = async () =>
  within(await screen.findByRole('table', { name: 'Workout history' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent)

it('shows one month from the address until it is cleared', async () => {
  setup([workout(2, '2026-02-03', 'Lower'), workout(1, '2026-01-05', 'Upper')], [], '/training/history?month=2026-01')
  expect(await screen.findByRole('link', { name: /Upper/ })).toBeVisible()
  expect(screen.queryByRole('link', { name: /Lower/ })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /January 2026.*show all months/ }))
  expect(await screen.findByRole('link', { name: /Lower/ })).toBeVisible()
})

it('lists the days Today calls missed, also when nothing was saved for them', async () => {
  const logged = workout(3, '2026-12-31', 'LOWER_A', 'MISSED')
  setup(
    [logged, workout(1, '2026-12-20', 'LOWER_B', 'MISSED')],
    [
      { date: '2026-12-28', status: 'MISSED', workoutType: 'UPPER_A', session: null },
      { date: '2026-12-29', status: 'MISSED', workoutType: 'LOWER_A', session: null },
      { date: '2026-12-30', status: 'REST', workoutType: 'REST', session: null },
      { date: '2026-12-31', status: 'MISSED', workoutType: 'LOWER_A', session: logged },
    ],
  )
  expect(await rows()).toEqual([
    'Lower ADec 31, 2026Missed–',
    'Lower ADec 29, 2026Missed–',
    'Upper ADec 28, 2026Missed–',
    'Lower BDec 20, 2026Missed–',
  ])
  expect(screen.getByRole('link', { name: 'Upper A' })).toHaveAttribute('href', '/?date=2026-12-28')
  expect(screen.getByText('4 sessions')).toBeVisible()
})

it('asks for more than a year of days in parts the server accepts', async () => {
  const days = setup(
    [workout(1, '2024-02-29', 'UPPER_A')],
    [
      { date: '2025-02-28', status: 'MISSED', workoutType: 'LOWER_A', session: null },
      { date: '2025-03-01', status: 'MISSED', workoutType: 'UPPER_B', session: null },
    ],
  )
  expect(await rows()).toHaveLength(3)
  const ranges = days.mock.calls.map(([range]) => range)
  expect(ranges[0]!.from).toBe('2024-02-29')
  expect(ranges.at(-1)!.to).toBe('2027-01-01')
  for (const { from, to } of ranges) expect(Date.parse(to) - Date.parse(from)).toBeLessThan(365 * 86_400_000)
})

it('leaves rest days out until they are asked for, and never calls them completed', async () => {
  setup([workout(2, '2026-12-30', 'REST'), workout(1, '2026-12-27', 'UPPER_A')])
  expect(await rows()).toEqual(['Upper ADec 27, 2026Completed3 sets, 100 kg'])
  await userEvent.click(screen.getByRole('button', { name: 'Show rest days' }))
  expect(await rows()).toEqual(['RestDec 30, 2026Rest–', 'Upper ADec 27, 2026Completed3 sets, 100 kg'])
  await userEvent.click(screen.getByRole('button', { name: 'Hide rest days' }))
  expect(await rows()).toHaveLength(1)
})
