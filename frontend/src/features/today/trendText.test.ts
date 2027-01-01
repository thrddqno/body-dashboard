import { expect, it } from 'vitest'
import { bedtimeText, nightsChart, weightChart, weightText } from './trendText'

const night = (date: string, sleepStart: string | null, wakeTime: string | null = null) => ({
  date,
  sleepStart,
  wakeTime,
  sleepMinutes: null,
})

it('puts a bedtime before midnight to the left of one after it', () => {
  const nights = [
    night('2026-01-06', '2026-01-05T23:00:00', '2026-01-06T07:00:00'),
    night('2026-01-07', null),
    night('2026-01-08', '2026-01-08T01:00:00', '2026-01-08T07:00:00'),
  ]
  const chart = nightsChart(nights)!
  expect(chart.axis).toEqual(['11 PM', '3 AM', '7 AM'])
  expect(chart.rows.map(({ from, to }) => [from, to])).toEqual([
    [0, 1],
    [null, null],
    [0.25, 1],
  ])
  expect(bedtimeText(nights)).toEqual({ time: '1:00 AM', text: 'Thursday, 2 hours later than Tuesday' })
  expect(nightsChart([night('2026-01-06', null)])).toBeNull()
})

it.each([
  ['2026-01-06T22:20:00', 'Wednesday, 40 min earlier than Tuesday'],
  ['2026-01-06T23:10:00', 'Wednesday, about the same as Tuesday'],
  ['2026-01-07T00:00:00', 'Wednesday, 1 hour later than Tuesday'],
])('compares a bedtime of %s', (start, text) => {
  expect(bedtimeText([night('2026-01-06', '2026-01-05T23:00:00'), night('2026-01-07', start)])?.text).toBe(text)
})

it('says how the average weight changed', () => {
  const change = (averageKg: number | null, weekBeforeKg: number | null) =>
    weightText({ averageKg, weekBeforeKg, points: [] })
  expect(change(115.3, 115.1)).toBe('up 0.2 kg on the week before')
  expect(change(115.1, 115.3)).toBe('down 0.2 kg on the week before')
  expect(change(115.1, 115.1)).toBe('about the same as the week before')
  expect(change(115.1, null)).toBeNull()
})

it('draws one weigh-in in the middle', () => {
  const points = [{ date: '2026-01-21', weightKg: 80, averageKg: 80 }]
  const chart = weightChart({ averageKg: 80, weekBeforeKg: null, points }, '2026-01-21', 100, 50, 10)
  expect(chart).toEqual({ first: '2026-01-01', dots: [{ date: '2026-01-21', x: 90, y: 25 }], line: '90,25' })
})
