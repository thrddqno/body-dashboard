import { expect, it } from 'vitest'
import { shiftDate } from '../../utils/format'
import { level, monthRange, rangeOf, recapMonth, squares, weekday } from './squares'

it('gives every day of a year its own square, in leap years too', () => {
  for (const [year, count] of [
    ['2024', 366],
    ['2026', 365],
  ] as const) {
    const { from, to } = rangeOf(year, '2026-12-30')
    const { dates, months } = squares(from, to)
    expect(dates).toHaveLength(count)
    expect(new Set(dates.map(({ column, row }) => `${column}-${row}`)).size).toBe(count)
    expect(dates.every(({ date, row }) => weekday(date) === row)).toBe(true)
    expect(months).toHaveLength(12)
  }
})
it('ends the last 12 months with today, in the 53rd week', () => {
  for (const today of ['2026-12-30', '2026-12-28', '2027-01-03']) {
    const { from, to } = rangeOf('', today)
    const { dates, columns } = squares(from, to)
    expect(weekday(from)).toBe(0)
    expect(columns).toBe(53)
    expect(dates.at(-1)!.date).toBe(today)
  }
})
it('shades a day against the best one', () => {
  const day = (sets: number) => ({ date: '2026-01-01', sets, volumeKg: 0 })
  expect([undefined, day(1), day(10), day(11), day(20)].map((item) => level(item, 20, 'sets'))).toEqual([0, 1, 2, 3, 4])
  expect(level(day(5), 0, 'volumeKg')).toBe(1)
})
it('offers a month on its last day and the week after', () => {
  expect(recapMonth('2026-12-30')).toBeNull()
  expect(recapMonth('2026-12-31')).toBe('2026-12')
  expect(recapMonth('2027-01-01')).toBe('2026-12')
  expect(recapMonth('2027-01-07')).toBe('2026-12')
  expect(recapMonth('2027-01-08')).toBeNull()
  expect(recapMonth('2028-02-28')).toBeNull()
  expect(recapMonth('2028-02-29')).toBe('2028-02')
  expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  expect(shiftDate(monthRange('2026-12').to, 1)).toBe('2027-01-01')
})
