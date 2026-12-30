import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import type { Analysis } from '../../api/contracts'
import { AnalysisSummary, NextUp } from './NextUp'

function show(result: Partial<Analysis> | null) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['analysis'], result && { generatedAt: '2026-12-13T00:00:00Z', interpretation: [], ...result })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AnalysisSummary />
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
    'Keep it manageable. Leave room.',
    'Protect Friday.',
    'Track sleep.',
    '1.5 hours more.',
  ])
  expect(screen.getByText(/From a previous week · Records changed since/)).toHaveTextContent(/^From Dec 13/)
  expect(screen.getByRole('link', { name: 'Read full weekly analysis' })).toHaveAttribute('href', '/progress/analysis')
})

it('shows the summary and interpretation beside the advice', () => {
  show({
    summary: 'A light week.',
    interpretation: ['**Sleep** held steady.'],
    recommendations: ['Walk.'],
    freshness: { previousWeek: false, updatedSinceGenerated: false },
  })
  expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
    'Summary',
    'Interpretation',
    'Next up',
  ])
  expect(screen.getByText('A light week.')).toBeVisible()
  expect(screen.getByText('Sleep')).toBeVisible()
})

it('links to generating one when there is none', () => {
  show(null)
  expect(screen.getByText('No weekly analysis has been generated yet.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Generate a weekly analysis' })).toBeVisible()
})
