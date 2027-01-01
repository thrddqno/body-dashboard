import { expect, it } from 'vitest'
import { adviceOf, changeText, factsOf, focusOf } from './text'

it('takes the first sentence as the focus, even when bold ends after it', () => {
  expect(focusOf('Sleep **8.5 h** or more. It helps. A lot.')).toEqual({
    focus: 'Sleep 8.5 h or more.',
    rest: 'It helps. A lot.',
  })
  expect(focusOf('**Go once. Then rest.** Good')).toEqual({ focus: 'Go once.', rest: 'Then rest. Good' })
  expect(focusOf('A light week')).toEqual({ focus: 'A light week', rest: '' })
})

it('splits advice into its cue and action, without the number it was given', () => {
  expect(adviceOf('**Friday, before Upper:** pack your bag.')).toEqual({
    cue: 'Friday, before Upper',
    action: 'Pack your bag.',
  })
  expect(adviceOf('**1. Keep it manageable.** Leave room.')).toEqual({
    cue: 'Keep it manageable',
    action: 'Leave room.',
  })
  expect(adviceOf('**3.** Track sleep.')).toEqual({ cue: '', action: 'Track sleep.' })
  expect(adviceOf('2. **Protect Friday.**')).toEqual({ cue: '', action: '**Protect Friday.**' })
  expect(adviceOf('1.5 hours more.')).toEqual({ cue: '', action: '1.5 hours more.' })
})

it('reads the recorded facts and keeps the ones it does not know', () => {
  const { facts, others, period } = factsOf([
    'Analysis period: Monday, Dec 28, 2026 to Sunday, Jan 3, 2027',
    'Latest weight: 114.50 kg',
    'Seven-day weight change: -0.05 kg',
    'Missed workouts: 2, 1 made up later',
    'Average mood: fine',
  ])
  expect(period).toBe('Dec 28 to Jan 3')
  expect(facts.weight).toEqual({ value: 114.5, unit: 'kg', note: '' })
  expect(facts.missed).toEqual({ value: 2, unit: '', note: '1 made up later' })
  expect(changeText(facts.week!, 7)).toMatch(/0\.05 kg in 7 days$/)
  expect(others).toEqual(['Average mood: fine'])
})

it('reads which days an average is of, when the analysis says so', () => {
  const { facts } = factsOf(['Average sleep: 6.9 hours, Dec 28 to Jan 1', 'Average steps: 2615 steps'])
  expect(facts.sleep).toEqual({ value: 6.9, unit: 'hours', note: 'Dec 28 to Jan 1' })
  expect(facts.steps).toEqual({ value: 2615, unit: 'steps', note: '' })
})
