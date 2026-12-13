import { expect, it } from 'vitest'
import { analysisFreshness, gapAction } from './model'
import type { Analysis } from '../../api/contracts'

it.each([
  ['No body weight metrics are available.', '/measurements'],
  ['Seven-day weight change is unavailable because an exact comparison date is missing.', '/measurements'],
  ['Average sleep is unavailable for the current seven-day recovery window.', '/daily-log'],
  ['Average steps are unavailable for the current seven-day recovery window.', '/daily-log'],
  ['No recent daily logs are available for recovery context.', '/daily-log'],
])('routes recorded gap %s', (fact, route) => expect(gapAction(fact)?.to).toBe(route))
it('does not invent unsupported energy or workout gap actions', () => {
  expect(gapAction('Missing energy')).toBeNull()
  expect(gapAction('No recent workouts are available for training context.')).toBeNull()
})
it('uses backend timestamps for freshness', () => {
  const analysis = { generatedAt: '2026-12-06T10:00:00Z' } as Analysis
  expect(analysisFreshness(analysis, '2026-12-13', [])).toEqual({ previousWeek: true, updated: false })
  expect(analysisFreshness(analysis, '2026-12-13', [{ createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-13T00:00:00Z' }]).updated).toBe(true)
})
