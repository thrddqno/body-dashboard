import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../../api/client'
import { newExercise } from './draft'
import { SetEditor } from './SetEditor'

afterEach(() => vi.restoreAllMocks())

it('shows the previous session sets returned by the backend lookup', async () => {
  const lookup = vi.spyOn(api, 'lastExercise').mockResolvedValue({
    workoutId: 4,
    date: '2026-12-08',
    sets: [{ id: 9, setNumber: 1, weightKg: 50, reps: 10, rir: 2, warmup: false }],
  })
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={cache}>
      <SetEditor
        exercise={newExercise(' Lat Pulldown ')}
        errors={{}}
        date="2026-12-15"
        excludeId={7}
        update={vi.fn()}
        remove={vi.fn()}
      />
    </QueryClientProvider>,
  )

  const sets = await screen.findByRole('list', { name: 'Previous session sets' })
  expect(within(sets).getByText(/50/)).toHaveTextContent('× 10 · 2 RIR')
  expect(lookup).toHaveBeenCalledWith('Lat Pulldown', '2026-12-15', 7, expect.any(AbortSignal))
})
