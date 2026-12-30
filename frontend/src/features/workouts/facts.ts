import type { Workout } from '../../api/contracts'
import { durationText, formatValue } from '../../utils/format'

export const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** What a finished workout came to. Sets in one that was not done are goals, so they are left out. */
export function workoutFacts({ status, sets, volumeKg, newRecords, durationMinutes }: Workout) {
  const done = status === 'COMPLETED' && sets > 0
  return [
    done && counted(sets, 'set'),
    done && `${formatValue(Math.round(volumeKg))} kg`,
    newRecords > 0 && counted(newRecords, 'new record'),
    durationMinutes && durationText(durationMinutes),
  ].filter((fact): fact is string => Boolean(fact))
}
