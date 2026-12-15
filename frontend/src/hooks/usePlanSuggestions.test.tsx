import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { TrainingPlan } from '../api/contracts'
import { usePlanSuggestions } from './usePlanSuggestions'

afterEach(() => vi.restoreAllMocks())
const plan = { workoutType: 'UPPER_A' } as TrainingPlan
function setup() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const apply = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={cache}>{children}</QueryClientProvider>
  )
  return { apply, ...renderHook(() => usePlanSuggestions('2026-12-15', apply), { wrapper }) }
}

it('ignores an obsolete plan response after switching to rest', async () => {
  let resolve!: (value: TrainingPlan) => void
  vi.spyOn(api, 'plan').mockImplementation(
    () =>
      new Promise<TrainingPlan>((done) => {
        resolve = done
      }),
  )
  const { result, apply } = setup()
  let pending!: Promise<void>
  act(() => {
    pending = result.current.load('UPPER_A')
  })
  await waitFor(() => expect(api.plan).toHaveBeenCalledOnce())
  await act(() => result.current.load(' rest '))
  await act(async () => {
    resolve(plan)
    await pending
  })
  expect(apply).not.toHaveBeenCalled()
  expect(result.current.status).toBe('idle')
})

it('keeps a failed load retryable and only applies a matching plan', async () => {
  vi.spyOn(api, 'plan').mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(plan)
  const { result, apply } = setup()
  await act(() => result.current.load('UPPER_A'))
  expect(result.current.status).toBe('error')
  expect(apply).not.toHaveBeenCalled()
  await act(() => result.current.load('UPPER_A'))
  expect(result.current.status).toBe('idle')
  expect(apply).toHaveBeenCalledWith(plan)
})
