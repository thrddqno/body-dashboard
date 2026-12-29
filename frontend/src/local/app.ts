import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core'
import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { openPhoneDb } from './db'
import { Store } from './store'
import { syncOnce, type Server } from './sync'

/** Native, because only native code can require the paired certificate. See SyncClient.java. */
const SyncHttp = registerPlugin<{
  post(request: Server & { body: string }): Promise<{ status: number; body: string }>
}>('SyncHttp')

let opened: Promise<Store> | undefined
export function phoneStore() {
  opened ??= openPhoneDb().then((db) => {
    const store = new Store(db)
    store.onChange = () => void quietSync()
    return store
  })
  // Lets Retry try again instead of repeating the first failure.
  opened.catch(() => {
    opened = undefined
  })
  return opened
}

export async function phoneRequest(path: string, method: string, body?: unknown, base?: unknown) {
  return (await phoneStore()).handle(path, method, body, base)
}

let client: QueryClient | undefined
let running: Promise<void> | undefined
let again = false

/** Resolves once synced; rejects with the reason when the server cannot be used. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    const store = await phoneStore()
    try {
      do {
        again = false
        const refused = await syncOnce(store, (server, body) => SyncHttp.post({ ...server, body }))
        if (refused) toast.warning('A change needs your attention. See Settings.', { duration: 10_000 })
      } while (again)
    } finally {
      await client?.invalidateQueries()
    }
  })().finally(() => {
    running = undefined
    // A change saved while this run was wrapping up.
    if (again) {
      again = false
      void quietSync()
    }
  })
  return running
}

/** Being away from home is normal, so automatic attempts fail quietly. Settings shows when it last worked. */
const quietSync = () => syncNow().catch(() => {})

/** The status bar icons must contrast with the theme chosen in the app, not the system one. */
export const matchSystemBars = (theme: 'light' | 'dark') =>
  SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })

export function startPhoneApp(queryClient: QueryClient) {
  client = queryClient
  if (!Capacitor.isNativePlatform()) return
  void quietSync()
  window.addEventListener('online', () => void quietSync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void quietSync()
  })
}
