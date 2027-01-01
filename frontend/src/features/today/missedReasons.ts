import { missedReasons, type MissedReason } from '../../api/contracts'

export const missedReasonText: Record<MissedReason, string> = {
  SLEPT_LATE: 'Slept too late',
  LOW_ENERGY: 'Low energy',
  NO_TIME: 'No time',
  SICK_OR_SORE: 'Sick or sore',
  OTHER: 'Something else',
}
export const missedReasonOptions = missedReasons.map((value) => ({ value, label: missedReasonText[value] }))
