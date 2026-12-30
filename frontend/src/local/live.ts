import { registerPlugin } from '@capacitor/core'
import { exercisesLoaded } from '../features/exercises/catalog'
import type { WorkoutDraft } from '../features/workout-logger/draft'
import { liveWorkout, type Live } from '../features/workout-logger/liveWorkout'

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
