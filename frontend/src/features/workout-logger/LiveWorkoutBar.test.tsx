import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { makeQueryClient } from '../../api/queries'
import { LiveWorkoutBar } from './LiveWorkoutBar'

const key = 'body-dashboard-workout'

it('asks before the stop button discards the workout', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const exercises = [{ name: 'Leg Press', plan: { sets: 3 }, targets: [], sets: [{ weightKg: 1, reps: 1 }] }]
  localStorage.setItem(
    key,
    JSON.stringify({ date: '2026-01-07', type: 'LOWER_A', notes: '', workout: null, exercises, current: 0 }),
  )
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <MemoryRouter>
        <LiveWorkoutBar />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Discard workout' }))
  expect(await screen.findByText('Its 1 logged set will be lost.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Keep' }))
  expect(localStorage.getItem(key)).toContain('LOWER_A')
  await user.click(await screen.findByRole('button', { name: 'Discard workout' }))
  await user.click(await screen.findByRole('button', { name: 'Discard workout' }))
  await waitFor(() => expect(localStorage.getItem(key)).toBe(''))
  await waitFor(() => expect(screen.queryByText('Lower A')).toBeNull())
  vi.unstubAllGlobals()
})
