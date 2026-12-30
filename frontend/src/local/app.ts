import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, type PluginListenerHandle } from '@capacitor/core'
import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { DailyLog, DashboardDay, Routine } from '../api/contracts'
import { localDate, shiftDate } from '../utils/format'
import { openPhoneDb } from './db'
import { days, weekOf } from './rules'
import { Store } from './store'
import { applySavedReply, batchSize, syncOnce, type Server } from './sync'

export type ReminderKind = 'WORKOUT' | 'LOG'
type Reminder = { on: boolean; time: string }

/**
 * Native code: only it can require the paired certificate (SyncClient.java) and run while the app is closed
 * (Background.java, Reminders.java).
 */
export const Phone = registerPlugin<{
  post(request: Server & { body: string }): Promise<{ status: number; body: string }>
  handOver(work: {
    request?: string
    /** Shaped like the server's reply. The phone keeps only what reminders and widgets show. */
    records: { days: DashboardDay[]; dailyLogs: DailyLog[]; routines: Routine[] }
  }): Promise<void>
  takeBack(): Promise<{ sent: string[] }>
  savedReply(): Promise<{ number?: number; body?: string }>
  dropReply(reply: { number: number }): Promise<void>
  getReminders(): Promise<{ allowed: boolean } & Record<ReminderKind, Reminder>>
  setReminder(reminder: Reminder & { kind: ReminderKind }): Promise<void>
  allowReminders(): Promise<{ allowed: boolean }>
  getHealth(): Promise<{
    supported: boolean
    connected: boolean
    background?: boolean
    days?: { date: string; steps?: number; sleepMinutes?: number }[]
  }>
  connectHealth(): Promise<void>
  openHealth(): Promise<void>
  getVersion(): Promise<{ version: string }>
  addListener(event: 'open', listener: (event: { path: string }) => void): Promise<PluginListenerHandle>
}>('SyncHttp')

let opened: Promise<Store> | undefined
export function phoneStore() {
  opened ??= openPhoneDb().then((db) => {
    const store = new Store(db)
    store.takeBack = async () => (await Phone.takeBack()).sent
    store.onChange = async () => {
      // Awaited, so a change is with the background worker even if the app is closed right after saving.
      await handOver(store)
      void quietSync()
    }
    return store
  })
  // Lets Retry try again instead of repeating the first failure.
  opened.catch(() => {
    opened = undefined
  })
  return opened
}

/** Leaves waiting changes with the worker, which sends them and fetches new records while the app is closed. */
async function handOver(store: Store) {
  try {
    const { url, token, certificate } = await store.meta()
    await store.handOver(batchSize, async (ops, state) => {
      const today = localDate()
      const { start } = weekOf(today)
      await Phone.handOver({
        request: url
          ? JSON.stringify({ url, token, certificate, ids: ops.map((op) => op.id), body: JSON.stringify({ ops }) })
          : undefined,
        records: {
          days: days(state, start, shiftDate(today, 14), today),
          dailyLogs: state.dailyLogs.filter((log) => log.date >= start),
          routines: state.routines,
        },
      })
    })
  } catch (error) {
    // The change itself is saved. Only sending it while the app is closed is affected.
    console.error('Could not prepare background sync', error)
  }
}

/** So today's steps and sleep show without the server. Without an answer, the last ones stay. */
async function readHealth(store: Store) {
  try {
    const { connected, days: read } = await Phone.getHealth()
    await store.setHealth((connected && read) || [])
  } catch (error) {
    console.warn('Health Connect could not be read', error)
  }
}

/** Takes in what the worker fetched while the app was closed. This works offline too. */
async function applyBackgroundReply(store: Store) {
  const { number, body } = await Phone.savedReply()
  if (number === undefined || !body) return 0
  const refused = await applySavedReply(store, body)
  await Phone.dropReply({ number })
  return refused
}

export async function phoneRequest(path: string, method: string, body?: unknown, base?: unknown) {
  return (await phoneStore()).handle(path, method, body, base)
}

let client: QueryClient | undefined
let running: Promise<void> | undefined
let again = false

const warnRefused = () => toast.warning('A change needs your attention. Open More, then Sync.', { duration: 10_000 })

/** Resolves once synced; rejects with the reason when the server cannot be used. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    const store = await phoneStore()
    try {
      const missed = await applyBackgroundReply(store)
      if (missed) warnRefused()
      await readHealth(store)
      // Show those records now: the sync below can take a while to fail when away from home.
      await client?.invalidateQueries()
      do {
        again = false
        if (await syncOnce(store, (server, body) => Phone.post({ ...server, body }))) warnRefused()
      } while (again)
    } finally {
      await handOver(store)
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

/** Being away from home is normal, so automatic attempts fail quietly. Sync settings show when it last worked. */
const quietSync = () => syncNow().catch(() => {})

/** The status bar icons must contrast with the theme chosen in the app, not the system one. */
export const matchSystemBars = (theme: 'light' | 'dark') =>
  SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })

export function startPhoneApp(queryClient: QueryClient, navigate: (path: string) => void) {
  client = queryClient
  if (!Capacitor.isNativePlatform()) return
  void Phone.addListener('open', ({ path }) => navigate(path))
  void quietSync()
  window.addEventListener('online', () => void quietSync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void quietSync()
  })
}
