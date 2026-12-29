import { queryOptions } from '@tanstack/react-query'
import { isApp } from '../../api/client'
import type { WorkoutDraft } from './draft'

const key = 'body-dashboard-workout'
const phoneStore = async () => (await import('../../local/app')).phoneStore()

/** In the app this is its database, which has the set on disk before "saved" is shown. */
export async function saveDraft(draft: WorkoutDraft | null) {
  const value = draft ? JSON.stringify(draft) : ''
  if (isApp) await (await phoneStore()).setMeta({ workoutDraft: value })
  else localStorage.setItem(key, value)
}

export const draftQuery = queryOptions({
  queryKey: ['workout-draft'],
  queryFn: async () => {
    const value = isApp ? (await (await phoneStore()).meta()).workoutDraft : localStorage.getItem(key)
    return value ? (JSON.parse(value) as WorkoutDraft) : null
  },
})
