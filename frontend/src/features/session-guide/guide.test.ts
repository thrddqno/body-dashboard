import { expect, it } from 'vitest'
import type { TrainingPlan } from '../../api/contracts'
import { guideModel } from './model'
import { sleepMinutes } from '../../utils/sleep'
import { createGuide } from './exportGuide'

const plan = { title: 'Upper B', date: '2026-12-12', workoutType: 'UPPER_B', subtitle: 'Upper body',
  exercises: [{ name: 'incline-dumbbell press', setPrescription: '2-3 sets', sets: null, reps: null, rir: null, rest: null, notes: null }],
} as TrainingPlan
it('preserves set ranges and matches spacing, case and hyphens', () => {
  const model = guideModel(plan)
  expect(model.exercises[0].sets).toBe('2-3 sets')
  expect(model.exercises[0].guidance?.muscles).toContain('Upper chest')
})
it('supports unknown exercises and rejects rest or empty plans', () => {
  expect(guideModel({ ...plan, exercises: [{ ...plan.exercises[0], name: 'Unknown' }] }).exercises[0].guidance).toBeNull()
  expect(() => guideModel({ ...plan, workoutType: 'REST' })).toThrow()
  expect(() => guideModel({ ...plan, exercises: [] })).toThrow()
})
it('creates one cover plus one exercise page with a stable filename', () => {
  const result = createGuide(plan)
  expect(result.pdf.getNumberOfPages()).toBe(2)
  expect(result.filename).toBe('todays-session-upper-b-2026-12-12.pdf')
})
it('calculates overnight and same-day sleep without treating missing times as zero', () => {
  expect(sleepMinutes('23:00', '07:30')).toBe(510)
  expect(sleepMinutes('01:00', '09:00')).toBe(480)
  expect(sleepMinutes('', '09:00')).toBeNull()
  expect(sleepMinutes('09:00', '09:00')).toBeNull()
})
it('adds continuation pages for long session orders and exercise content', () => {
  const longName = 'A long exercise name '.repeat(12)
  const result = createGuide({ ...plan, exercises: Array.from({ length: 40 }, () => ({
    ...plan.exercises[0], name: longName, notes: 'A long instruction '.repeat(100),
  })) })
  expect(result.pdf.getNumberOfPages()).toBeGreaterThan(41)
})
