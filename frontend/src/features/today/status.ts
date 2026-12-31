import type { DayStatus } from '../../api/contracts'
/** As short as a day of the week strip needs. */
export const statusLabels: Record<DayStatus, string> = {
  DONE: 'Done',
  MISSED: 'Missed',
  TODAY: 'Gym',
  PLANNED: 'Gym',
  REST: 'Rest',
  MOVED: 'Moved',
  NO_PLAN: 'None',
}
/** A newer server can answer a status this version does not know. Such a day looks like one without a plan. */
export const shownStatus = (status: DayStatus): DayStatus => (Object.hasOwn(statusLabels, status) ? status : 'NO_PLAN')
export const statusTones = {
  DONE: 'success',
  MISSED: 'amber',
  TODAY: 'accent',
  PLANNED: 'neutral',
  REST: 'neutral',
  MOVED: 'neutral',
  NO_PLAN: 'neutral',
} as const satisfies Record<DayStatus, string>
