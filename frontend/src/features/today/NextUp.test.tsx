import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'
import { api, ApiError } from '../../api/client'
import type { Analysis, DashboardDay, Settings } from '../../api/contracts'
import { makeQueryClient, queries } from '../../api/queries'
import { settingsApi } from '../../api/settings'
import { NextUp } from './NextUp'

const plan: Analysis = {
  // 11:49 PM in Manila.
  generatedAt: '2026-12-31T15:49:00Z',
  summary: '**Do one short workout.** Everything else is extra. Rest well.',
  knownFacts: [],
  dataGaps: [],
  freshness: { previousWeek: false, updatedSinceGenerated: false },
  interpretation: ['You missed **two** days.'],
  strengths: [],
  concerns: [],
  recommendations: ['**Saturday, when you start Upper B:** pick a few exercises.'],
}
afterEach(() => {
  toast.dismiss()
  vi.restoreAllMocks()
})

function show(result: Partial<Analysis> | null | Error, provider: Settings['config']['provider'] = 'CLAUDE_CODE') {
  const latest = vi.spyOn(api, 'latestAnalysis')
  if (result instanceof Error) latest.mockRejectedValue(result)
  else latest.mockResolvedValue(result && { ...plan, ...result })
  vi.spyOn(settingsApi, 'get').mockResolvedValue({ config: { provider } } as Settings)
  const generate = vi.spyOn(api, 'generateAnalysis')
  const cache = makeQueryClient()
  cache.setDefaultOptions({ queries: { retry: false } })
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter>
        <NextUp today="2027-01-01" />
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), latest, generate, cache }
}
const steps = () => within(screen.getByRole('list', { name: 'What to do' })).getAllByRole('listitem')

it('leads with the first sentence, and says when the plan was made in Manila', async () => {
  const { generate } = show({})
  expect(await screen.findByRole('heading', { name: 'Do one short workout.' })).toBeVisible()
  expect(screen.getByText('Everything else is extra. Rest well.')).toBeVisible()
  expect(steps().map((step) => step.querySelector('strong')!.textContent)).toEqual(['Saturday, when you start Upper B'])
  expect(screen.getByText('Pick a few exercises.')).toBeVisible()
  expect(screen.getByText(/^From/)).toHaveTextContent(/^From Dec 31, 11:49 PM\.$/)
  expect(generate).not.toHaveBeenCalled()
})

it.each([1, 3, 5])('shows all %d steps in the order given', async (count) => {
  show({ recommendations: Array.from({ length: count }, (_, index) => `**Step ${index}:** do it.`) })
  await screen.findByText('Step 0')
  expect(steps().map((step) => step.textContent)).toEqual(
    Array.from({ length: count }, (_, index) => `Step ${index}Do it.`),
  )
})

it('shows only the summary without steps, and hides an empty why', async () => {
  show({ summary: 'A light week.', recommendations: [], interpretation: [] })
  expect(await screen.findByRole('heading', { name: 'A light week.' })).toBeVisible()
  expect(screen.queryByRole('list')).toBeNull()
  expect(screen.queryByRole('button', { name: 'See why' })).toBeNull()
})

it('shows a step without a title whole, and HTML as plain text', async () => {
  show({ recommendations: ['Walk <b>20</b> minutes <img src=x>.', '**Protect Friday.**'] })
  expect(await screen.findByText('Walk <b>20</b> minutes <img src=x>.')).toBeVisible()
  expect(steps()[1]).toHaveTextContent(/^Protect Friday\.$/)
  expect(document.querySelector('.up-next :is(img, li b)')).toBeNull()
})

it('opens why in place', async () => {
  const { user } = show({})
  const button = await screen.findByRole('button', { name: 'See why' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByText('You missed two days.')).not.toBeVisible()
  await user.click(button)
  expect(screen.getByRole('button', { name: 'Hide why' })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByText('You missed two days.')).toBeVisible()
})

it('says that records changed, or that the plan is from last week', async () => {
  show({ freshness: { previousWeek: true, updatedSinceGenerated: true } })
  expect(await screen.findByText(/This plan is from last week\. Your records changed since\./)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Update plan' })).toHaveClass('button-primary')
})

it('updates once however often it is tapped, and every view of the plan gets the new one', async () => {
  const { user, generate, cache } = show({})
  let finish!: (result: Analysis) => void
  generate.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  await user.click(await screen.findByRole('button', { name: 'Update plan' }))
  const button = await screen.findByRole('button', { name: 'Updating…' })
  expect(button).toBeDisabled()
  await user.click(button)
  expect(screen.getByRole('heading', { name: 'Do one short workout.' })).toBeVisible()
  finish({ ...plan, summary: 'A new plan.' })
  expect(await screen.findByRole('heading', { name: 'A new plan.' })).toBeVisible()
  expect(generate).toHaveBeenCalledTimes(1)
  // The AI analysis page reads the same.
  expect(cache.getQueryData(queries.analysis().queryKey)?.summary).toBe('A new plan.')
})

it('keeps the old plan when an update fails', async () => {
  const { user, generate } = show({})
  generate.mockRejectedValue(new ApiError(503, 'The AI did not answer.'))
  await user.click(await screen.findByRole('button', { name: 'Update plan' }))
  expect(await screen.findByText('The AI did not answer.')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Do one short workout.' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Update plan' })).toBeEnabled()
})

it('offers to make the first plan', async () => {
  const { user, generate } = show(null)
  generate.mockResolvedValue(plan)
  expect(await screen.findByRole('heading', { name: 'No plan yet' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Make a plan' }))
  expect(await screen.findByRole('heading', { name: 'Do one short workout.' })).toBeVisible()
})

it('tries again after a failed load', async () => {
  const { user, latest } = show(new ApiError(500, 'No answer.'))
  expect(await screen.findByText('No answer.')).toBeVisible()
  latest.mockResolvedValue(plan)
  await user.click(screen.getByRole('button', { name: /try again|retry/i }))
  expect(await screen.findByRole('heading', { name: 'Do one short workout.' })).toBeVisible()
})

it('shows the schedule without the AI badge while the AI is off', async () => {
  const day = (date: string, status: string, workoutType: string) => ({ date, status, workoutType }) as DashboardDay
  vi.spyOn(api, 'days').mockResolvedValue([day('2027-01-01', 'REST', 'REST'), day('2027-01-02', 'PLANNED', 'UPPER_B')])
  show(null, 'NONE')
  expect(await screen.findByRole('heading', { name: 'Upper B is tomorrow.' })).toBeVisible()
  await waitFor(() => expect(screen.queryByText('AI')).toBeNull())
  expect(screen.queryByRole('button')).toBeNull()
})
