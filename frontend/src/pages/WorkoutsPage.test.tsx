import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Workout } from '../api/contracts'
import { WorkoutsPage } from './WorkoutsPage'

it('shows one month from the address until it is cleared', async () => {
  const workout = (id: number, date: string, workoutType: string) =>
    ({
      id,
      date,
      workoutType,
      status: 'COMPLETED',
      sets: 3,
      volumeKg: 100,
      newRecords: 0,
      exercises: [],
    }) as unknown as Workout
  const all = [workout(2, '2026-02-03', 'Lower'), workout(1, '2026-01-05', 'Upper')]
  vi.spyOn(api, 'dashboard').mockReturnValue(new Promise(() => undefined))
  vi.spyOn(api, 'workouts').mockResolvedValue(all)
  vi.spyOn(api, 'workoutPage').mockResolvedValue({ workouts: all, totalElements: 2, totalPages: 1 } as never)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/training/history?month=2026-01']}>
        <WorkoutsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('link', { name: /Upper/ })).toBeVisible()
  expect(screen.queryByRole('link', { name: /Lower/ })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /January 2026.*show all months/ }))
  expect(await screen.findByRole('link', { name: /Lower/ })).toBeVisible()
})
