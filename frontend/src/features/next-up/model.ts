import type { Analysis } from '../../api/contracts'
import { weekFor } from '../../utils/format'

// These are recorded backend facts, not generated recommendation text.
const gapRoutes = new Map([
  ['No body weight metrics are available.', ['/measurements', 'Add measurement']],
  ['Seven-day weight change is unavailable because an exact comparison date is missing.', ['/measurements', 'Open measurements']],
  ['Average sleep is unavailable for the current seven-day recovery window.', ['/daily-log', 'Log sleep']],
  ['Average steps are unavailable for the current seven-day recovery window.', ['/daily-log', 'Log steps']],
  ['No recent daily logs are available for recovery context.', ['/daily-log', 'Open daily log']],
])
export function gapAction(fact: string) {
  const route = gapRoutes.get(fact)
  return route ? { fact, to: route[0], label: route[1] } : null
}
export function analysisFreshness(analysis: Analysis, today: string, records: { createdAt: string; updatedAt?: string }[]) {
  const generated = new Date(analysis.generatedAt).getTime()
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(analysis.generatedAt))
  return {
    previousWeek: date < weekFor(today).from,
    updated: records.some(record => [record.createdAt, record.updatedAt].some(value => value && new Date(value).getTime() > generated)),
  }
}
