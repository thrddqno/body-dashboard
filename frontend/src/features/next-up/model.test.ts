import { expect, it } from 'vitest'
import { gapAction, gapLabel } from './model'

it.each([
  ['NO_BODY_WEIGHT', '/measurements'],
  ['SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE', '/measurements'],
  ['AVERAGE_SLEEP_UNAVAILABLE', '/daily-log'],
  ['AVERAGE_STEPS_UNAVAILABLE', '/daily-log'],
  ['NO_RECENT_DAILY_LOGS', '/daily-log'],
] as const)('routes recorded gap %s', (code, route) => expect(gapAction(code)?.to).toBe(route))
it('does not invent unsupported workout or unknown gap actions', () => {
  expect(gapAction('UNKNOWN')).toBeNull()
  expect(gapAction('ADHERENCE_UNAVAILABLE')).toBeNull()
  expect(gapAction('NO_RECENT_WORKOUTS')).toBeNull()
})
it('labels unknown gaps with their recorded message', () => {
  expect(gapLabel({ code: 'UNKNOWN', message: 'A retired gap.' })).toBe('A retired gap.')
  expect(gapLabel({ code: 'NO_BODY_WEIGHT', message: 'ignored' })).toBe('No weight logged')
})
