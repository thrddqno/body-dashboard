import { expect, it } from 'vitest'
import { sleepMinutes } from './sleep'

it('handles midnight and rejects invalid or ambiguous time entries', () => {
  expect(sleepMinutes('23:30', '07:00')).toBe(450)
  expect(sleepMinutes('00:00', '08:00')).toBe(480)
  for (const [start, end] of [
    ['', '07:00'],
    ['24:00', '07:00'],
    ['23:60', '07:00'],
    ['7:00', '08:00'],
    ['07:00', '07:00'],
  ] as const) {
    expect(sleepMinutes(start, end)).toBeNull()
  }
})
