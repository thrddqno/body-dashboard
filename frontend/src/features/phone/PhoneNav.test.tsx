import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { makeQueryClient } from '../../api/queries'
import { localDate } from '../../utils/format'
import { PhoneNav } from './PhoneNav'

const show = () =>
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <MemoryRouter>
        <PhoneNav />
      </MemoryRouter>
    </QueryClientProvider>,
  )

afterEach(() => localStorage.clear())

it('opens the workout preview for today', async () => {
  show()
  expect(await screen.findByRole('link', { name: 'Log a workout' })).toHaveAttribute('href', `/workout/${localDate()}`)
})

it('returns to the unfinished workout instead of starting another', async () => {
  localStorage.setItem(
    'body-dashboard-workout',
    JSON.stringify({ date: '2026-01-07', type: 'LOWER_A', notes: '', workout: null, exercises: [], current: 0 }),
  )
  show()
  expect(await screen.findByRole('link', { name: 'Resume workout' })).toHaveAttribute(
    'href',
    '/workout/2026-01-07?type=LOWER_A',
  )
})
