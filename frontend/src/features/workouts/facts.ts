import type { Workout } from '../../api/contracts'
import { durationText, formatValue } from '../../utils/format'
import { nameKey } from './rest'

export const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** What a finished workout came to. Sets in one that was not done are goals, so they are left out. */
export function workoutFacts({
  status,
  sets,
  volumeKg,
  newRecords,
  durationMinutes,
}: Pick<Workout, 'status' | 'sets' | 'volumeKg' | 'newRecords' | 'durationMinutes'>) {
  const done = status === 'COMPLETED' && sets > 0
  return [
    done && counted(sets, 'set'),
    done && `${formatValue(Math.round(volumeKg))} kg`,
    newRecords > 0 && counted(newRecords, 'new record'),
    durationMinutes && durationText(durationMinutes),
  ].filter((fact): fact is string => Boolean(fact))
}

/** The last finished workout of the same name before this one. */
export const timeBefore = (workout: Workout, all: Workout[]) =>
  all
    .filter(
      (item) =>
        item.status === 'COMPLETED' &&
        item.sets > 0 &&
        item.date < workout.date &&
        nameKey(item.workoutType) === nameKey(workout.workoutType),
    )
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0]
