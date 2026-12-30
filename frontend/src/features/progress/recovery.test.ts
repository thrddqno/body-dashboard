import { expect, it } from 'vitest'
import { recoveryLevel } from './recovery'

it('colors a recorded day, even a zero, and leaves an empty one blank', () => {
  expect([null, 0, 359, 360, 420, 480].map((value) => recoveryLevel('sleepMinutes', value))).toEqual([0, 1, 1, 2, 3, 4])
  expect([undefined, 4_999, 5_000, 7_500, 12_000].map((value) => recoveryLevel('steps', value))).toEqual([
    0, 1, 2, 3, 4,
  ])
})
