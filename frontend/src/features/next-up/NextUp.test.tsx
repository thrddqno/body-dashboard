import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import type { Analysis } from '../../api/contracts'
import { NextUp } from './NextUp'
vi.mock('../../hooks/useGenerateAnalysis', () => ({
  useGenerateAnalysis: () => ({ generate: vi.fn(), isPending: false }),
}))
const fresh = { previousWeek: false, updatedSinceGenerated: false }
function show(result: Analysis | null) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['analysis'], result)
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Tooltip.Provider>
          <NextUp />
        </Tooltip.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
it.each([0, 1, 4])('shows every one of %s recommendations in full', (count) => {
  show({
    summary: 'Summary',
    generatedAt: '2026-12-13T00:00:00Z',
    freshness: fresh,
    dataGaps: [],
    recommendations: Array.from({ length: count }, (_, i) => `Recommendation ${i}`),
  } as unknown as Analysis)
  expect(screen.queryAllByRole('listitem')).toHaveLength(count)
  expect(screen.getByRole('link', { name: 'Read full weekly analysis' })).toHaveAttribute('href', '/progress/analysis')
})
it('offers generation without an analysis', () => {
  show(null)
  expect(screen.getByRole('button', { name: 'Generate weekly analysis' })).toBeVisible()
})

it.each([0, 1, 3])('shows %s recorded gaps before AI advice without summary or duplicate workout action', (count) => {
  show({
    summary: 'Hidden summary',
    generatedAt: '2026-12-13T00:00:00Z',
    freshness: fresh,
    recommendations: [],
    dataGaps: [
      { code: 'NO_BODY_WEIGHT', message: 'No body weight metrics are available.' },
      {
        code: 'AVERAGE_SLEEP_UNAVAILABLE',
        message: 'Average sleep is unavailable for the current seven-day recovery window.',
      },
      { code: 'UNKNOWN', message: 'An unknown recorded gap.' },
    ].slice(0, count),
  } as unknown as Analysis)
  expect(document.querySelectorAll('.next-up-action')).toHaveLength(count)
  expect(screen.queryByText('Hidden summary')).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Start workout' })).not.toBeInTheDocument()
  expect(screen.getByText('No recommendations in this analysis.')).toBeVisible()
})

it('shows backend freshness flags with a regenerate action', () => {
  show({
    summary: 'S',
    generatedAt: '2026-12-06T00:00:00Z',
    freshness: { previousWeek: true, updatedSinceGenerated: true },
    recommendations: [],
    dataGaps: [],
  } as unknown as Analysis)
  expect(screen.getByText('From a previous week')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Regenerate' })).toBeVisible()
})
