import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { Phone, phoneStore, syncNow } from './app'

export const phoneQuery = queryOptions({
  queryKey: ['phone'],
  queryFn: async () => {
    const store = await phoneStore()
    const meta = await store.meta()
    return {
      paired: !!meta.url,
      lastSync: meta.lastSync,
      waiting: (await store.outbox()).length,
      attention: await store.attention(),
    }
  },
})

export function useSync() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: syncNow,
    onSettled: () => cache.invalidateQueries({ queryKey: phoneQuery.queryKey }),
  })
}

export const remindersQuery = queryOptions({ queryKey: ['phone', 'reminders'], queryFn: () => Phone.getReminders() })
export const healthQuery = queryOptions({ queryKey: ['phone', 'health'], queryFn: () => Phone.getHealth() })
