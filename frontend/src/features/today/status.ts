import type { DayStatus } from '../../api/contracts'
export const statusLabels: Record<DayStatus, string> = {
  DONE: 'Done',
  MISSED: 'Missed',
  TODAY: 'Today',
  PLANNED: 'Planned',
  REST: 'Rest',
  NO_PLAN: 'No plan',
}
export const statusTones = {
  DONE: 'success',
  MISSED: 'amber',
  TODAY: 'accent',
  PLANNED: 'neutral',
  REST: 'neutral',
  NO_PLAN: 'neutral',
} as const satisfies Record<DayStatus, string>
