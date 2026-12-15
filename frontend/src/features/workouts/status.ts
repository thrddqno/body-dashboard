import type { WorkoutStatus } from '../../api/contracts'

export const statusOptions: { value: WorkoutStatus; label: string }[] = [
  { value: 'PLANNED', label: 'Planned' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'MISSED', label: 'Missed' },
]
