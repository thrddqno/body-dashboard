import { Tooltip } from 'radix-ui'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import type { Analysis, Dashboard } from '../../api/contracts'
import { NextUp } from './NextUp'
vi.mock('../analysis/useGenerateAnalysis', () => ({ useGenerateAnalysis: () => ({ generate: vi.fn(), isPending: false }) }))
const dashboard = { today: { date: '2026-12-13', dailyLog: null }, body: { recentMetrics: [] }, training: { latestWorkout: null } } as unknown as Dashboard
function show(result: Analysis | null) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['analysis'], result)
  return render(<QueryClientProvider client={client}><MemoryRouter><Tooltip.Provider><NextUp dashboard={dashboard} /></Tooltip.Provider></MemoryRouter></QueryClientProvider>)
}
it.each([0, 1, 4])('shows every one of %s recommendations in full', count => {
  show({ summary: 'Summary', generatedAt: '2026-12-13T00:00:00Z', dataGaps: [], recommendations: Array.from({ length: count }, (_, i) => `Recommendation ${i}`) } as unknown as Analysis)
  expect(screen.queryAllByRole('listitem')).toHaveLength(count)
  expect(screen.getByRole('link', { name: 'Read full weekly analysis' })).toHaveAttribute('href', '/analysis')
})
it('offers generation without an analysis', () => {
  show(null)
  expect(screen.getByRole('button', { name: 'Generate weekly analysis' })).toBeVisible()
})

it.each([0, 1, 3])('shows %s recorded gaps before AI advice without summary or duplicate workout action', count => {
  show({ summary: 'Hidden summary', generatedAt: '2026-12-13T00:00:00Z', recommendations: [], dataGaps: [
    'No body weight metrics are available.',
    'Average sleep is unavailable for the current seven-day recovery window.',
    'An unknown recorded gap.',
  ].slice(0, count) } as unknown as Analysis)
  expect(document.querySelectorAll('.next-up-action')).toHaveLength(count)
  expect(screen.queryByText('Hidden summary')).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Start workout' })).not.toBeInTheDocument()
  expect(screen.getByText('No recommendations in this analysis.')).toBeVisible()
})
