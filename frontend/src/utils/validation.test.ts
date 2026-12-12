import { expect, it } from 'vitest'
import { fieldErrors, integerLimits, numberError, numberFrom } from './validation'

it('distinguishes blank values and zero', () => {
  expect(numberFrom('')).toBeNull()
  expect(numberFrom('0')).toBe(0)
  expect(numberError('0', integerLimits)).toBeUndefined()
  expect(numberError('', { ...integerLimits, required: true })).toBe('Enter a value.')
})

it('validates ranges, precision, and integer fit before submitting', () => {
  const hours = { min: 0, max: 24, decimals: 2 }
  expect(numberError('24', hours)).toBeUndefined()
  expect(numberError('7.5', hours)).toBeUndefined()
  expect(numberError('25', hours)).toContain('0 to 24')
  expect(numberError('7.555', hours)).toContain('2 decimal')
  expect(numberError('2.5', integerLimits)).toContain('whole number')
  expect(numberError('2147483648', integerLimits)).toContain('2147483647')
  expect(fieldErrors({ steps: undefined, weight: 'Required' })).toEqual({ weight: 'Required' })
})
