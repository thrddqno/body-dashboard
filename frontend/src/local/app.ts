import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, type PluginListenerHandle } from '@capacitor/core'
import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { DailyLog, DashboardDay, Routine } from '../api/contracts'
import { localDate, shiftDate } from '../utils/format'
import { openPhoneDb } from './db'
import { copyPhoto, listPhotos, removePhoto } from './photos'
import { days, weekOf } from './rules'
import { Store } from './store'
import { applySavedReply, batchSize, changesText, countChanges, pending, syncOnce, type Server } from './sync'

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
    store.copyPhoto = copyPhoto
    store.onChange = async () => {
      // Awaited, so a change is with the background worker even if the app is closed right after saving.
      await handOver(store)
      void autoSync()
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

/** A workout's photo goes with the workout. Whatever is left over goes next time. */
async function removeOldPhotos(store: Store) {
  try {
    for (const id of await store.photosToRemove(Object.keys(await listPhotos()))) await removePhoto(id)
  } catch (error) {
    console.warn('Photos of deleted workouts could not be removed', error)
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
  if (number === undefined || !body) return
  await applySavedReply(store, body)
  await Phone.dropReply({ number })
}

export async function phoneRequest(path: string, method: string, body?: unknown, base?: unknown) {
  return (await phoneStore()).handle(path, method, body, base)
}

let client: QueryClient | undefined
let running: Promise<void> | undefined
let again = false

// One toast each, so a new result replaces the last one.
const failedToast = 'sync-failed'
const refusedToast = 'sync-refused'
let openPath: (path: string) => void = () => {}

class SyncFailure extends Error {
  constructor(
    cause: unknown,
    public failed: number,
    public total: number,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
  }
}

/** Resolves once synced; rejects with the reason when the server cannot be used. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    const store = await phoneStore()
    const before = await pending(store)
    let failure: { cause: unknown } | undefined
    try {
      await applyBackgroundReply(store)
      await readHealth(store)
      // Show those records now: the sync below can take a while to fail when away from home.
      await client?.invalidateQueries()
      do {
        again = false
        await syncOnce(store, (server, body) => Phone.post({ ...server, body }))
      } while (again)
    } catch (cause) {
      failure = { cause }
    }
    const { failed, refused, total } = countChanges(before, await pending(store))
    if (refused)
      toast.warning(`${changesText(refused, total)} ${refused === 1 ? 'needs' : 'need'} your attention`, {
        id: refusedToast,
        duration: 10_000,
        action: { label: 'Review', onClick: () => openPath('/you/data') },
      })
    await removeOldPhotos(store)
    await handOver(store)
    await client?.invalidateQueries()
    if (failure) throw new SyncFailure(failure.cause, failed, total)
    toast.dismiss(failedToast)
  })().finally(() => {
    running = undefined
    // A change saved while this run was wrapping up.
    if (again) {
      again = false
      void autoSync()
    }
  })
  return running
}

/** For syncs nobody is watching. The sync screen shows its own errors, and other screens show if the phone's data fails. */
export const autoSync = () =>
  syncNow().catch((error: unknown) => {
    if (!(error instanceof SyncFailure)) return
    const { failed, total, message } = error
    toast.error(failed ? `${changesText(failed, total)} not synced` : 'Not synced. Nothing is waiting to send.', {
      id: failedToast,
      description: failed ? `Saved on this phone. ${message}` : message,
      action: { label: 'Retry', onClick: () => void autoSync() },
    })
  })

/** The status bar icons must contrast with the theme chosen in the app, not the system one. */
export const matchSystemBars = (theme: 'light' | 'dark') =>
  SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })

export function startPhoneApp(queryClient: QueryClient, navigate: (path: string) => void) {
  client = queryClient
  openPath = navigate
  if (!Capacitor.isNativePlatform()) return
  void Phone.addListener('open', ({ path }) => navigate(path))
  void autoSync()
  window.addEventListener('online', () => void autoSync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void autoSync()
  })
}
