import { useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { Workout } from '../../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../../api/queries'
import { useSave } from '../../hooks/useSave'

/** Changes the note or the length of a workout, and nothing else in it. */
export function useCorrection(workout: Workout | null | undefined, success: string, onSaved: () => void) {
  const cache = useQueryClient()
  return useSave({
    save: (change: Partial<Pick<Workout, 'notes' | 'durationMinutes'>>) => {
      if (!workout) throw new Error('This workout is still loading.')
      const id = String(workout.id)
      const values = { ...workout, ...change }
      return workout.status === 'COMPLETED'
        ? api.correctWorkout(id, values, workout)
        : api.updateWorkout(id, values, workout)
    },
    success,
    onCommitted: (result) => {
      cache.setQueryData(queries.workout(String(result.id)).queryKey, result)
      invalidateRecordViews(cache, queryKeys.workouts)
    },
    onSaved,
  })
}
