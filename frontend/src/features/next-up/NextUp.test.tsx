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
  return render(<QueryClientProvider client={client}><MemoryRouter><NextUp dashboard={dashboard} /></MemoryRouter></QueryClientProvider>)
}
it.each([0, 1, 4])('shows at most three of %s recommendations', count => {
  show({ summary: 'Summary', generatedAt: '2026-12-13T00:00:00Z', dataGaps: [], recommendations: Array.from({ length: count }, (_, i) => `Recommendation ${i}`) } as unknown as Analysis)
  expect(screen.queryAllByRole('listitem')).toHaveLength(Math.min(count, 3))
  expect(screen.getByRole('link', { name: `See all ${count} recommendations` })).toHaveAttribute('href', '/analysis')
})
it('offers generation without an analysis', () => {
  show(null)
  expect(screen.getByRole('button', { name: 'Generate weekly analysis' })).toBeVisible()
})
