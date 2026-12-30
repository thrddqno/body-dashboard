import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Measurement } from '../api/contracts'
import { queries } from '../api/queries'
import { MeasurementsPage } from './MeasurementsPage'

afterEach(() => vi.restoreAllMocks())

function setup(history: Measurement[] = [], start = '/progress') {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  cache.setQueryData(queries.measurements().queryKey, history)
  vi.spyOn(api, 'dashboard').mockReturnValue(new Promise(() => undefined))
  const router = createMemoryRouter([{ path: '/progress', element: <MeasurementsPage /> }], {
    initialEntries: [start],
  })
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, user: userEvent.setup() }
}

it('corrects a saved measurement and keeps its date', async () => {
  const metric = { id: 4, date: '2026-01-05', weightKg: 84, waistCm: 90, bodyFatPercentage: null, createdAt: '' }
  const save = vi.spyOn(api, 'correctMeasurement').mockResolvedValue(metric)
  const { user } = setup([metric])
  await user.click(screen.getByRole('button', { name: /^Edit .*5/ }))
  expect(await screen.findByRole('dialog')).toHaveAccessibleDescription(/Jan 5/)
  const weight = screen.getByLabelText('Weight (kg)')
  expect(weight).toHaveValue('84')
  await user.clear(weight)
  await user.type(weight, '83.5')
  await user.clear(screen.getByLabelText('Waist (cm)'))
  await user.keyboard('{Escape}')
  await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
  await user.click(screen.getByRole('button', { name: 'Save measurement' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(save).toHaveBeenCalledWith(
    { date: '2026-01-05', weightKg: 83.5, waistCm: null, bodyFatPercentage: null },
    metric,
  )
})
