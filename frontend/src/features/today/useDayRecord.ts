import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../api/client'
import type { DashboardDay, WorkoutStatus } from '../../api/contracts'
import { invalidateRecordViews, queryKeys } from '../../api/queries'
import { useSave } from '../../hooks/useSave'

type DayRecord = { type: string; status: WorkoutStatus; notes?: string | null }

/** Changes the day's own planned or missed record when there is one, so the day never gets two. */
async function save({ date, session }: DashboardDay, { type, status, notes }: DayRecord) {
  if (!session || session.status === 'COMPLETED')
    return api.createWorkout({ date, workoutType: type, status, notes: notes ?? null, exercises: [] })
  const id = String(session.id)
  if (type !== session.workoutType || notes !== undefined) {
    const current = await api.workout(id)
    if (!current) throw new ApiError(404, 'This workout no longer exists.')
    const changed = { ...current, workoutType: type, notes: notes === undefined ? current.notes : notes }
    await api.updateWorkout(id, changed, current)
  }
  return api.updateStatus(id, status)
}

/** Says that a day was missed or a rest day, with or without a note. */
export function useDayRecord(day: DashboardDay, success: string, onSaved?: () => void) {
  const cache = useQueryClient()
  return useSave({
    save: (record: DayRecord) => save(day, record),
    success,
    onCommitted: () => invalidateRecordViews(cache, queryKeys.workouts),
    onSaved,
  })
}
