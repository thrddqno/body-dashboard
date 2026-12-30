import { workoutVolume } from '../../local/rules'
import { formatValue, workoutType } from '../../utils/format'
import { figureFor } from '../exercises/catalog'
import { workoutLogUrl } from '../workouts/links'
import { loggedSets, targetSets, toWorkout, type WorkoutDraft } from './draft'

export type Live = {
  title: string
  text: string
  detail: string
  /** Zero when nothing is planned, so there is no progress to show. */
  total: number
  done: number
  /** In milliseconds, for the card's own timer. Zero when the workout is not timed. */
  startedAt: number
  figure?: string
  /** The logging screen. Adding `&finish` opens its last step. */
  path: string
}

/** What the workout card shows on the lock screen and in the app. */
export function liveWorkout(draft: WorkoutDraft): Live {
  const exercise = draft.exercises[draft.current]
  const planned = exercise ? targetSets(exercise) : 0
  const logged = exercise?.sets.length ?? 0
  const done = loggedSets(draft)
  const anyPlan = draft.exercises.some((item) => targetSets(item) > 0)
  // Sets beyond the plan count on both sides, so it never passes the end.
  const total = anyPlan
    ? draft.exercises.reduce((sum, item) => sum + Math.max(targetSets(item), item.sets.length), 0)
    : 0
  const path = workoutLogUrl(draft.date, draft.type || undefined, draft.workout?.id)
  const kg = formatValue(Math.round(workoutVolume(toWorkout(draft))))
  return {
    title: draft.type ? workoutType(draft.type) : 'Workout',
    // The set comes first, because a long exercise name is cut off.
    text: !exercise
      ? 'No exercises yet'
      : planned && logged >= planned
        ? `${logged} ${logged === 1 ? 'set' : 'sets'} done, ${exercise.name}`
        : `Set ${logged + 1}${planned ? ` of ${planned}` : ''}, ${exercise.name}`,
    detail: `${total ? `${done} of ${total}` : done} ${(total || done) === 1 ? 'set' : 'sets'}, ${kg} kg`,
    total,
    done,
    startedAt: draft.startedAt ? Date.parse(draft.startedAt) : 0,
    figure: exercise && figureFor(exercise.name),
    // The notification's Finish button adds `&finish` to this.
    path: path.includes('?') ? path : `${path}?`,
  }
}
