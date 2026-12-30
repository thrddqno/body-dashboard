import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { queries } from '../api/queries'
import type { DailyLog } from '../api/contracts'
import { DailyLogPage } from './DailyLogPage'

const day = '2026-08-30'
const log = {
  id: 1,
  date: day,
  sleepMinutes: 450,
  steps: 3000,
  energy: null,
  painNotes: null,
  recoveryNotes: 'Fine ',
  estimatedCalories: null,
  estimatedProteinGrams: null,
  importedFields: [],
} as unknown as DailyLog

afterEach(() => vi.unstubAllGlobals())

function setup(saved: DailyLog | null = log) {
  const requests: { method?: string; body: { values: object; base: object | null } }[] = []
  // The steps changed elsewhere after the page was opened, so the reply has the merged day.
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as (typeof requests)[number]['body']
    requests.push({ method: init.method, body })
    return Response.json({ ...log, ...body.values, steps: 9000 })
  })
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  cache.setQueryData(queries.dailyLog(day).queryKey, saved)
  cache.setQueryData(queries.dailyLog('2026-08-29').queryKey, null)
  const router = createMemoryRouter([{ path: '/daily-log/:date', element: <DailyLogPage /> }], {
    initialEntries: ['/daily-log/2026-08-29', `/daily-log/${day}`],
  })
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { requests, router, user: userEvent.setup() }
}
const reload = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

it('sends what the form started from, then shows the merged day', async () => {
  const { requests, router, user } = setup()
  await user.type(await screen.findByLabelText('Estimated calories (kcal)'), '2100')
  expect(reload()).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Save daily log' }))

  await waitFor(() => expect(screen.getByLabelText('Steps')).toHaveValue('9000'))
  expect(requests).toHaveLength(1)
  expect(requests[0]!.method).toBe('PATCH')
  expect(requests[0]!.body.values).toMatchObject({ steps: 3000, estimatedCalories: 2100, recoveryNotes: 'Fine ' })
  expect(requests[0]!.body.base).toMatchObject({ steps: 3000, estimatedCalories: null, recoveryNotes: 'Fine ' })

  // Saved, so nothing asks any more.
  expect(reload()).toBe(false)
  await user.click(screen.getByRole('link', { name: 'Previous day' }))
  expect(router.state.location.pathname).toBe('/daily-log/2026-08-29')
})

it('sends an emptied field as empty', async () => {
  const { requests, user } = setup()
  await user.clear(await screen.findByLabelText('Sleep (hours)'))
  await user.click(screen.getByRole('button', { name: 'Save daily log' }))
  await waitFor(() => expect(requests).toHaveLength(1))
  expect(requests[0]!.body.values).toMatchObject({ sleepMinutes: null, steps: 3000 })
  expect(requests[0]!.body.base).toMatchObject({ sleepMinutes: 450 })
})

it('saves a day that has no record yet', async () => {
  const { requests, user } = setup(null)
  await user.type(await screen.findByLabelText('Steps'), '5000')
  await user.click(screen.getByRole('button', { name: 'Save daily log' }))
  await waitFor(() => expect(requests).toHaveLength(1))
  expect(requests[0]!.body.base).toBeNull()
})

it('asks before changing the day or going back, and keeps what was typed', async () => {
  const { router, user } = setup()
  const steps = await screen.findByLabelText('Steps')
  await user.type(steps, '1')
  await user.click(screen.getByRole('link', { name: 'Previous day' }))
  await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
  expect(router.state.location.pathname).toBe(`/daily-log/${day}`)
  expect(steps).toHaveValue('30001')

  // The Android back button goes back in the page's history.
  await act(() => router.navigate(-1))
  await user.click(await screen.findByRole('button', { name: 'Leave' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/daily-log/2026-08-29'))
  await waitFor(() => expect(reload()).toBe(false))
})

it('does not ask when nothing changed or a change was undone', async () => {
  const { router, user } = setup()
  const steps = await screen.findByLabelText('Steps')
  await user.type(steps, '1{Backspace}')
  expect(reload()).toBe(false)
  await user.click(screen.getByRole('link', { name: 'Previous day' }))
  expect(router.state.location.pathname).toBe('/daily-log/2026-08-29')
})
