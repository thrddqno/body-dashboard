import { expect, it } from 'vitest'
import { nightOf, nightText, sleepMinutes } from './sleep'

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

it('puts a bedtime on the evening before or after midnight', () => {
  const night = (start: string, wake: string) => Object.values(nightOf('2026-01-03', start, wake))
  expect(night('23:30', '06:00')).toEqual(['2026-01-02T23:30:00', '2026-01-03T06:00:00'])
  expect(night('00:45', '07:00')).toEqual(['2026-01-03T00:45:00', '2026-01-03T07:00:00'])
  expect(night('08:00', '14:00')).toEqual(['2026-01-03T08:00:00', '2026-01-03T14:00:00'])
  expect(night('23:30', '')).toEqual(['2026-01-02T23:30:00', null])
  expect(night('00:45', '')).toEqual(['2026-01-03T00:45:00', null])
  expect(night('', '06:00')).toEqual([null, '2026-01-03T06:00:00'])
})

it('describes a night with what was recorded', () => {
  const [sleepStart, wakeTime] = ['2026-01-02T23:30:00', '2026-01-03T06:00:00']
  expect(nightText({ sleepStart, wakeTime, sleepMinutes: 380 })).toBe('11:30 PM to 6:00 AM, 6h 20m asleep')
  expect(nightText({ sleepStart, wakeTime, sleepMinutes: 360 })).toBe('11:30 PM to 6:00 AM, 6h asleep')
  expect(nightText({ sleepStart, wakeTime, sleepMinutes: null })).toBe('11:30 PM to 6:00 AM')
  expect(nightText({ wakeTime, sleepMinutes: 45 })).toBe('Awake at 6:00 AM, 45m asleep')
  expect(nightText({ sleepStart: '2026-01-03T00:05:00' })).toBe('Asleep from 12:05 AM')
  expect(nightText({ sleepMinutes: 380 })).toBeNull()
})
