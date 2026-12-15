import { workoutType } from '../../utils/format'

const currentTypes = ['UPPER_A', 'LOWER_A', 'UPPER_B', 'LOWER_B', 'FULLBODY', 'REST']
export const legacyWorkoutTypes = ['PUSH', 'PULL', 'LEGS', 'UPPER', 'LOWER']

export function workoutTypeOptions(extra: string[] = []) {
  return [...new Set([...currentTypes, ...extra.filter(Boolean)])].map((value) => ({
    value,
    label: workoutType(value),
  }))
}
