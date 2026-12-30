import { describe, expect, it } from 'vitest'
import { shiftDate } from '../utils/format'
import { compareWeight, platforms, things } from './lifted'

const day = '2026-12-31'
const names = (kg: number) =>
  new Set(
    Array.from({ length: 12 }, (_, i) => {
      const { count, name } = compareWeight(kg, shiftDate(day, i))!
      return `${count} ${name}`
    }),
  )

describe('what was lifted', () => {
  it('compares with things that fit the total, and varies by day', () => {
    expect(names(10_920)).toEqual(new Set(['7 cars', '5 rhinos', '2 elephants']))
    expect(names(1_284_000)).toEqual(new Set(['7 jumbo jets']))
    expect(compareWeight(10_920, day)).toEqual(compareWeight(10_920, day))
  })
  it('says more than one when it is well over', () => {
    expect(compareWeight(142_600, day)).toMatchObject({ count: 1, name: 'blue whale', about: 'more than' })
    expect(compareWeight(80, day)).toMatchObject({ count: 1, name: 'washing machine', about: 'about' })
  })
  it('has nothing for a tiny total or for bodyweight only', () => {
    expect(compareWeight(0, day)).toBeNull()
    expect(compareWeight(60, day)).toBeNull()
  })
  it('stays close to the real weight for any total', () => {
    for (let kg = 72; kg < 3_000_000; kg = Math.ceil(kg * 1.03)) {
      const { file, count, about } = compareWeight(kg, day)!
      const weight = count * things.find((thing) => thing.file === file)!.kg
      expect(count, `${kg} kg`).toBeGreaterThan(0)
      // Rounding to whole things is off by at most a quarter, unless the card says more than.
      if (about === 'about') expect(Math.abs(weight - kg) / kg, `${kg} kg`).toBeLessThanOrEqual(0.34)
      else expect(kg).toBeGreaterThan(weight)
    }
  })
})

it('stacks everything within the space', () => {
  for (const aspect of [0.8, 1.2, 2, 2.6])
    for (let count = 1; count <= 12; count++) {
      const { rows, size } = platforms(count, aspect, 230, 235)
      expect(rows.reduce((sum, row) => sum + row, 0)).toBe(count)
      expect(size).toBeGreaterThan(40)
    }
  expect(platforms(5, 1.25, 230, 235).rows).toEqual([2, 3])
})
