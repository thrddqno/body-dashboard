import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import type { Analysis } from '../../api/contracts'
import { NextUp } from './NextUp'

function show(result: Partial<Analysis> | null) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['analysis'], result && { generatedAt: '2026-12-13T00:00:00Z', interpretation: [], ...result })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NextUp />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('shows all advice in full without repeating its numbers, and says how old it is', () => {
  show({
    recommendations: [
      '**1. Keep it manageable.** Leave room.',
      '2. **Protect Friday.**',
      '**3.** Track sleep.',
      '1.5 hours more.',
    ],
    freshness: { previousWeek: true, updatedSinceGenerated: true },
  })
  const items = within(screen.getByRole('list')).getAllByRole('listitem')
  expect(items.map((item) => item.textContent?.trim())).toEqual([
    'Keep it manageableLeave room.',
    'Protect Friday.',
    'Track sleep.',
    '1.5 hours more.',
  ])
  expect(screen.getByText(/From a previous week · Records changed since/)).toHaveTextContent(/^From Dec 13/)
  expect(screen.getByRole('link', { name: 'See why' })).toHaveAttribute('href', '/progress/analysis')
})

it('leads with the focus and leaves the rest to the analysis page', () => {
  show({
    summary: '**Go once.** Everything else is extra.',
    interpretation: ['You missed two.'],
    recommendations: ['Walk.'],
    freshness: { previousWeek: false, updatedSinceGenerated: false },
  })
  expect(screen.getByRole('heading')).toHaveTextContent('Your plan this week')
  expect(screen.getByText('Go once.')).toBeVisible()
  expect(screen.queryByText(/Everything else|You missed two/)).toBeNull()
})

it('links to generating one when there is none', () => {
  show(null)
  expect(screen.getByText('No weekly analysis has been generated yet.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Generate a weekly analysis' })).toBeVisible()
})
