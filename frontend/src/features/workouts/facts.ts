import type { Workout } from '../../api/contracts'
import { durationText, formatValue } from '../../utils/format'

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

const order = (workout: Workout) => `${workout.date} ${workout.createdAt}`

/** Finished workouts up to this one, oldest first. Nothing logged for a later day is in it. */
export const finishedUpTo = (workout: Workout, all: Workout[]) =>
  all
    .filter((item) => item.status === 'COMPLETED' && item.sets > 0 && order(item) <= order(workout))
    .sort((a, b) => (order(a) < order(b) ? -1 : 1))

/** More kg lifted than every earlier finished workout. The first one has nothing to beat. */
export function highestTotal(workout: Workout, all: Workout[]) {
  const earlier = finishedUpTo(workout, all).filter((item) => item.id !== workout.id)
  return earlier.length > 0 && earlier.every((item) => item.volumeKg < workout.volumeKg)
}

type Sets = Workout['exercises'][number]['sets']

/** "3 × 12 at 175 kg", or "12 and 6 at 48 kg, then 9 at 29 kg". A change of weight starts a new part. */
export function setsText(sets: Sets) {
  const parts: { weightKg: number; reps: number[] }[] = []
  for (const { weightKg, reps } of sets.filter((set) => !set.warmup)) {
    const last = parts.at(-1)
    if (last && last.weightKg === weightKg) last.reps.push(reps)
    else parts.push({ weightKg, reps: [reps] })
  }
  const text = parts
    .map(({ weightKg, reps }) => {
      const counts =
        reps.length > 1 && reps.every((value) => value === reps[0])
          ? `${reps.length} × ${reps[0]}`
          : [reps.slice(0, -1).join(', '), reps.at(-1)].filter((part) => part !== '').join(' and ')
      return weightKg
        ? `${counts} at ${formatValue(weightKg, 'kg')}`
        : `${counts}${parts.length > 1 ? ' without weight' : ''}`
    })
    .join(', then ')
  const warmups = sets.filter((set) => set.warmup).length
  return [text, warmups > 0 && counted(warmups, 'warm-up set')].filter(Boolean).join(', plus ') || 'No sets'
}
