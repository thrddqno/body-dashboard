import { registerPlugin } from '@capacitor/core'
import { exercisesLoaded, figureFor } from '../features/exercises/catalog'
import { loggedSets, targetSets, toWorkout, type WorkoutDraft } from '../features/workout-logger/draft'
import { workoutLogUrl } from '../features/workouts/links'
import { formatValue, workoutType } from '../utils/format'
import { workoutVolume } from './rules'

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

const Card = registerPlugin<{
  show(live: Live): Promise<void>
  hide(): Promise<void>
  overLock(state: { on: boolean }): Promise<void>
}>('LiveWorkout')

let shown = ''

/** Losing the card must never get in the way of logging, so its errors are only reported. */
const report = (error: unknown) => console.warn('The workout card could not be updated', error)

export async function showLive(draft: WorkoutDraft) {
  await exercisesLoaded()
  const live = liveWorkout(draft)
  const next = JSON.stringify(live)
  if (next === shown) return
  shown = next
  return Card.show(live).catch(report)
}

export function hideLive() {
  shown = ''
  return Card.hide().catch(report)
}

export const overLock = (on: boolean) => Card.overLock({ on }).catch(report)
