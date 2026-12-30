import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { api } from '../../api/client'
import type { Op } from '../store'
import { AttentionItem } from './Attention'

const resolve = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../app', () => ({ phoneStore: () => Promise.resolve({ resolve }) }))

const seen = { date: '2026-01-05', workoutType: 'UPPER_A', status: 'COMPLETED', notes: 'Old', exercises: [] }
const op = (over: Partial<Op>): Op => ({ id: '1', type: 'SAVE_WORKOUT', occurredAt: '', body: {}, base: seen, ...over })

it.each([
  [
    'deleted on the server, edited here',
    { op: op({ body: { ...seen, notes: 'Mine' } }), status: 'DELETED' as const, current: null },
    ['Phone: Mine', 'Server: Deleted'],
    ['Keep it deleted', 'Restore with my edit'],
  ],
  [
    'deleted here, edited on the server',
    { op: op({ type: 'DELETE_WORKOUT' }), status: 'SUPERSEDED' as const, current: { ...seen, notes: 'Theirs' } },
    ['Phone: Old', 'Server: Theirs'],
    ['Keep it', 'Delete it anyway'],
  ],
])('asks about a record %s', async (_, item, versions, [drop, use]) => {
  vi.spyOn(api, 'routines').mockResolvedValue([])
  const whole = { ...item, fields: ['notes'], message: '' }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AttentionItem item={whole} />
    </QueryClientProvider>,
  )
  expect(screen.getByRole('heading', { name: /Upper A, .*Jan 5/ })).toBeVisible()
  for (const version of versions) expect(screen.getByText(version)).toBeVisible()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: drop }))
  expect(resolve).toHaveBeenLastCalledWith(whole, false)
  await user.click(screen.getByRole('button', { name: use }))
  expect(resolve).toHaveBeenLastCalledWith(whole, true)
})
