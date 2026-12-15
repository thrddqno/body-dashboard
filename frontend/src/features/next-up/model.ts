import type { DataGap, DataGapCode } from '../../api/contracts'

// Codes are recorded backend facts; labels and routes are presentation only.
const gapActions: Partial<Record<DataGapCode, { to: string; label: string }>> = {
  NO_BODY_WEIGHT: { to: '/measurements', label: 'Log weight' },
  SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE: { to: '/measurements', label: 'Log weight' },
  AVERAGE_SLEEP_UNAVAILABLE: { to: '/daily-log', label: 'Log sleep' },
  AVERAGE_STEPS_UNAVAILABLE: { to: '/daily-log', label: 'Log steps' },
  NO_RECENT_DAILY_LOGS: { to: '/daily-log', label: 'Open daily log' },
}
export function gapAction(code: DataGapCode) {
  return gapActions[code] ?? null
}

const gapLabels: Partial<Record<DataGapCode, string>> = {
  NO_BODY_WEIGHT: 'No weight logged',
  SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE: 'No weigh-in to compare',
  AVERAGE_SLEEP_UNAVAILABLE: 'No sleep logged in this window',
  AVERAGE_STEPS_UNAVAILABLE: 'No steps logged in this window',
  NO_RECENT_DAILY_LOGS: 'No recent daily logs',
  ADHERENCE_UNAVAILABLE: 'No planned workouts this week',
  NO_RECENT_WORKOUTS: 'No recent workouts',
}
export function gapLabel(gap: DataGap) {
  return gapLabels[gap.code] ?? gap.message
}
