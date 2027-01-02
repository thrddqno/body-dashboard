import { describe, expect, it } from 'vitest'
import {
  dateRange,
  durationText,
  elapsedTime,
  formatChange,
  formatValue,
  hoursToMinutes,
  isDate,
  minutesToHours,
  shiftDate,
  workoutType,
} from './format'

describe('presentation formatting', () => {
  it('distinguishes missing values from recorded zero', () => {
    expect(formatValue(null)).toBe('Not recorded')
    expect(formatValue(0, 'kg')).toBe('0 kg')
    expect(formatChange(0.5, 'kg')).toBe('+0.5 kg')
    expect(formatChange(-0.5, 'kg')).toBe('-0.5 kg')
  })
  it('writes running and finished times', () => {
    expect([0, 245_999, 3_845_000, -5000].map(elapsedTime)).toEqual(['0:00', '4:05', '1:04:05', '0:00'])
    expect([1, 60, 65, 1440].map(durationText)).toEqual(['1 min', '1 h', '1 h 5 min', '24 h'])
  })
  it('round trips saved sleep minutes through the two-decimal form', () => {
    for (const minutes of [0, 1, 419, 450, 479, 1439]) {
      expect(hoursToMinutes(minutesToHours(minutes, 2))).toBe(minutes)
    }
    expect(minutesToHours(419)).toBe(7)
  })
  it('validates dates and advances across month and year boundaries', () => {
    expect(isDate('2026-02-29')).toBe(false)
    expect(isDate('2024-02-29')).toBe(true)
    expect(isDate('0000-01-01')).toBe(false)
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01')
    expect(dateRange('2026-12-31', '2027-01-01')).toContain('2026')
    expect(workoutType('FULLBODY')).toBe('Full body')
    expect(workoutType('FULL_BODY_2')).toBe('Full Body B')
  })
})
