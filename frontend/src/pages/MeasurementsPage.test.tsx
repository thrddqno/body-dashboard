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

async function setup() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  cache.setQueryData(queries.measurements().queryKey, [])
  vi.spyOn(api, 'dashboard').mockReturnValue(new Promise(() => undefined))
  const router = createMemoryRouter([{ path: '/measurements', element: <MeasurementsPage /> }], {
    initialEntries: ['/measurements?new'],
  })
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, user: userEvent.setup(), weight: await screen.findByLabelText('Weight (kg)') }
}

it('asks once before closing a filled form', async () => {
  const { router, user, weight } = await setup()
  await user.type(weight, '80')
  await user.keyboard('{Escape}')
  await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
  expect(weight).toHaveValue('80')

  await user.click(screen.getByRole('button', { name: 'Close' }))
  await user.click(await screen.findByRole('button', { name: 'Leave' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(router.state.location.search).toBe('')
})

it('closes without asking when empty or saved', async () => {
  const save = vi.spyOn(api, 'createMeasurement').mockResolvedValue({ id: 1 } as Measurement)
  const { user } = await setup()
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

  await user.click(screen.getAllByRole('button', { name: 'Add measurement' })[0]!)
  await user.type(await screen.findByLabelText('Weight (kg)'), '80')
  await user.click(screen.getByRole('button', { name: 'Save measurement' }))
  await waitFor(() => expect(save).toHaveBeenCalled())
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})
