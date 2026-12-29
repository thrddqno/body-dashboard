import { useQuery } from '@tanstack/react-query'
import { queries } from '../../api/queries'
import { workoutType } from '../../utils/format'
import { nameKey } from './rest'

export const legacyWorkoutTypes = ['PUSH', 'PULL', 'LEGS', 'UPPER', 'LOWER']

/** Your routines and Rest, then any `extra` types that are not among them. */
export function useWorkoutTypes(extra: string[] = []) {
  const routines = useQuery(queries.routines()).data ?? []
  const names = [...routines.filter((routine) => !routine.archived).map((routine) => routine.name), 'REST', ...extra]
  const byKey = new Map<string, string>()
  for (const name of names) if (name && !byKey.has(nameKey(name))) byKey.set(nameKey(name), name)
  return [...byKey.values()].map((value) => ({ value, label: workoutType(value) }))
}
