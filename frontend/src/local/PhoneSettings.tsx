import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { WorkoutInput } from '../api/contracts'
import { ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Button, Field, Input } from '../components/ui'
import { formatValue, minutesToHours, recordDate, syncTime, timestamp, workoutType } from '../utils/format'
import { matchSystemBars, Phone, phoneStore, syncNow, type ReminderKind } from './app'
import type { Attention, Fields } from './store'
import { readPairingCode } from './sync'

const phoneQuery = queryOptions({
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

function useSync() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: syncNow,
    onSettled: () => cache.invalidateQueries({ queryKey: phoneQuery.queryKey }),
  })
}

function PairingForm({ sync }: { sync: ReturnType<typeof useSync> }) {
  const [code, setCode] = useState('')
  const pair = useMutation({
    mutationFn: async () => {
      const server = readPairingCode(code)
      // A restored server may count time from before the last reply, so the next one is always accepted.
      await (await phoneStore()).setMeta({ ...server, generatedAt: '' })
      await sync.mutateAsync()
    },
    onSuccess: () => {
      setCode('')
      toast.success('Phone paired and synced.')
      // Reminders are on by default, and this is the first moment they make sense.
      void Phone.allowReminders()
    },
  })
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault()
        pair.mutate()
      }}
    >
      <Field label="Pairing code" hint="Run deploy/pair-phone.sh on your PC to get it.">
        {(props) => (
          <textarea
            {...props}
            className="control"
            rows={4}
            value={code}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value)}
          />
        )}
      </Field>
      {pair.error && (
        <p role="alert" className="field-error">
          {pair.error.message}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={pair.isPending || !code.trim()}>
        {pair.isPending ? 'Connecting…' : 'Pair and sync'}
      </Button>
    </form>
  )
}

/** The first sync brings the training plan and goals, so nothing useful can be shown before it. */
export function PhoneGate({ theme, children }: { theme: 'light' | 'dark'; children: ReactNode }) {
  const phone = useQuery(phoneQuery)
  const sync = useSync()
  useEffect(() => void matchSystemBars(theme), [theme])
  if (phone.isPending) return <Loading label="Opening your journal" />
  if (phone.isError) return <ErrorState error={phone.error} retry={() => void phone.refetch()} />
  if (phone.data.lastSync) return children
  return (
    <>
      <PageHeader
        context="Set up"
        title="Pair with your PC"
        description="Do this once on your home Wi-Fi. After that, the app works offline."
      />
      <Panel title="Home server">
        <PairingForm sync={sync} />
      </Panel>
    </>
  )
}

export function SyncStatus() {
  const { data } = useQuery(phoneQuery)
  if (!data) return null
  const count = data.attention.length
  if (count)
    return (
      <strong className="needs-attention">{count === 1 ? '1 change needs' : `${count} changes need`} attention</strong>
    )
  if (data.waiting) return data.waiting === 1 ? '1 change waiting to send' : `${data.waiting} changes waiting to send`
  return data.lastSync ? `Synced ${syncTime(data.lastSync)}` : 'Not synced yet'
}

const fieldLabels: Record<string, string> = {
  date: 'Date',
  workoutType: 'Workout',
  status: 'Status',
  notes: 'Notes',
  exercises: 'Exercises and sets',
  sleepMinutes: 'Sleep',
  steps: 'Steps',
  energy: 'Energy',
  painNotes: 'Pain or soreness',
  recoveryNotes: 'Recovery notes',
  estimatedCalories: 'Calories',
  estimatedProteinGrams: 'Protein',
  weightKg: 'Weight',
  waistCm: 'Waist',
  bodyFatPercentage: 'Body fat',
}
const units: Record<string, string> = {
  estimatedCalories: 'kcal',
  estimatedProteinGrams: 'g',
  weightKg: 'kg',
  waistCm: 'cm',
  bodyFatPercentage: '%',
}

function fieldText(field: string, value: unknown): string {
  if (value == null) return 'Not recorded'
  if (field === 'exercises') {
    const exercises = value as WorkoutInput['exercises']
    if (!exercises.length) return 'None'
    return exercises
      .map(
        ({ exerciseName, sets }) =>
          `${exerciseName}: ${sets.map((set) => `${formatValue(set.weightKg)} × ${set.reps}`).join(', ') || 'no sets'}`,
      )
      .join('; ')
  }
  if (field === 'sleepMinutes') return `${minutesToHours(Number(value), 2)} h`
  if (typeof value === 'number') return formatValue(value, units[field])
  if (field === 'date') return recordDate(value as string)
  return ['workoutType', 'status', 'energy'].includes(field) ? workoutType(value as string) : (value as string)
}

function attentionTitle({ op }: Attention) {
  if (op.type === 'SAVE_WORKOUT')
    return `${workoutType(op.body.workoutType as string)}, ${recordDate(op.body.date as string)}`
  return op.type === 'SAVE_DAILY_LOG'
    ? `Daily log, ${recordDate(op.date!)}`
    : `Measurement, ${recordDate(op.body.date as string)}`
}

function AttentionItem({ item }: { item: Attention & { current: Fields | null } }) {
  const cache = useQueryClient()
  const resolve = useMutation({
    mutationFn: async (useMine: boolean) => (await phoneStore()).resolve(item, useMine),
    onSuccess: () => cache.invalidateQueries(),
  })
  return (
    <section className="attention-item">
      <h3>{attentionTitle(item)}</h3>
      <p className="muted">
        {item.status === 'REJECTED'
          ? `The server refused this change: ${item.message}`
          : 'This was also changed on the server, and that edit was newer.'}
      </p>
      <dl className="stat-rows">
        {item.fields.map((field) => (
          <div key={field}>
            <dt>{fieldLabels[field] ?? field}</dt>
            <dd>
              <div>Phone: {fieldText(field, item.op.body[field])}</div>
              <div className="muted">Server: {fieldText(field, item.current?.[field])}</div>
            </dd>
          </div>
        ))}
      </dl>
      {resolve.error && (
        <p role="alert" className="field-error">
          {resolve.error.message}
        </p>
      )}
      <div className="form-footer">
        <Button disabled={resolve.isPending} onClick={() => resolve.mutate(false)}>
          Discard
        </Button>
        <Button variant="primary" disabled={resolve.isPending} onClick={() => resolve.mutate(true)}>
          Use mine
        </Button>
      </div>
    </section>
  )
}

const remindersQuery = queryOptions({ queryKey: ['phone', 'reminders'], queryFn: () => Phone.getReminders() })
const reminderLabels: Record<ReminderKind, string> = {
  WORKOUT: 'Planned workout not logged',
  LOG: 'Daily log missing',
}

function ReminderSettings() {
  const cache = useQueryClient()
  const reminders = useQuery(remindersQuery)
  const refresh = () => cache.invalidateQueries({ queryKey: remindersQuery.queryKey })
  const change = useMutation({
    mutationFn: (reminder: Parameters<typeof Phone.setReminder>[0]) => Phone.setReminder(reminder),
    onSettled: refresh,
  })
  const allow = useMutation({
    mutationFn: async () => {
      if (!(await Phone.allowReminders()).allowed)
        throw new Error('Notifications are blocked. Allow them for Body Dashboard in Android settings.')
    },
    onSettled: refresh,
  })
  if (reminders.isPending) return <Loading compact label="Loading reminders" />
  if (reminders.isError) return <ErrorState error={reminders.error} retry={() => void reminders.refetch()} />
  const { data } = reminders
  const error = change.error ?? allow.error
  return (
    <div className="form-stack">
      {!data.allowed && (
        <>
          <p>Android is not showing notifications from this app.</p>
          <Button variant="primary" disabled={allow.isPending} onClick={() => allow.mutate()}>
            Allow notifications
          </Button>
        </>
      )}
      {(['WORKOUT', 'LOG'] as const).map((kind) => (
        <div key={kind} className="reminder-row">
          <label>
            <input
              type="checkbox"
              checked={data[kind].on}
              disabled={change.isPending}
              onChange={(event) => change.mutate({ kind, on: event.target.checked, time: data[kind].time })}
            />
            {reminderLabels[kind]}
          </label>
          <Input
            type="time"
            aria-label={`${reminderLabels[kind]}: time`}
            value={data[kind].time}
            disabled={!data[kind].on || change.isPending}
            onChange={(event) => event.target.value && change.mutate({ kind, on: true, time: event.target.value })}
          />
        </div>
      ))}
      {error && (
        <p role="alert" className="field-error">
          {error.message}
        </p>
      )}
    </div>
  )
}

const healthQuery = queryOptions({ queryKey: ['phone', 'health'], queryFn: () => Phone.getHealth() })

function HealthSettings({ sync }: { sync: ReturnType<typeof useSync> }) {
  const cache = useQueryClient()
  // Access is also changed on Android's own screen, so look again on return.
  const health = useQuery({ ...healthQuery, refetchOnWindowFocus: 'always' })
  const connect = useMutation({
    mutationFn: () => Phone.connectHealth(),
    onSuccess: () => sync.mutate(),
    onSettled: () => cache.invalidateQueries({ queryKey: healthQuery.queryKey }),
  })
  const open = useMutation({ mutationFn: () => Phone.openHealth() })
  if (health.isPending) return <Loading compact label="Checking access" />
  if (health.isError) return <ErrorState error={health.error} retry={() => void health.refetch()} />
  const { supported, connected, background, days = [] } = health.data
  if (!supported) return <p>This needs Android 14 or newer. You can still enter sleep and steps yourself.</p>
  const latest = days.at(-1)
  return (
    <div className="form-stack">
      {connected ? (
        <p>
          {latest
            ? `Latest, ${recordDate(latest.date)}: ${[
                latest.steps && `${formatValue(latest.steps)} steps`,
                latest.sleepMinutes && `${minutesToHours(latest.sleepMinutes, 2)} h sleep`,
              ]
                .filter(Boolean)
                .join(', ')}.`
            : 'Nothing from Mi Fitness in the past week. Turn on Health Connect in Mi Fitness, sync your band, and check that Health Connect lists Mi Fitness as a data source.'}
        </p>
      ) : (
        <p>
          Reads only your steps and sleep, and sends them only to your PC. It fills blank fields and never replaces what
          you typed.
        </p>
      )}
      {connected && !background && <p>To sync while the app is closed, also allow access in the background.</p>}
      {(connect.error ?? open.error) && (
        <p role="alert" className="field-error">
          {(connect.error ?? open.error)!.message}
        </p>
      )}
      {!(connected && background) && (
        <Button variant="primary" disabled={connect.isPending} onClick={() => connect.mutate()}>
          {connected ? 'Allow in the background' : 'Connect sleep and steps'}
        </Button>
      )}
      {(connected || connect.isError) && (
        <Button disabled={open.isPending} onClick={() => open.mutate()}>
          Open Health Connect
        </Button>
      )}
    </div>
  )
}

export function PhoneSettings() {
  const phone = useQuery(phoneQuery)
  const sync = useSync()
  if (phone.isPending) return <Loading label="Loading settings" />
  if (phone.isError) return <ErrorState error={phone.error} retry={() => void phone.refetch()} />
  const { lastSync, waiting, attention } = phone.data
  return (
    <>
      <PageHeader context="Preferences" title="Settings" description="Sync between this phone and your PC." />
      <div className="page-stack">
        {attention.length > 0 && (
          <Panel title="Needs attention" subtitle="Changes from this phone that the server did not take">
            {attention.map((item) => (
              <AttentionItem key={item.op.id} item={item} />
            ))}
          </Panel>
        )}
        <Panel title="Sync">
          <div className="form-stack">
            <p>
              {lastSync ? `Last synced ${timestamp(lastSync)}.` : 'Not synced yet.'}{' '}
              {waiting ? `${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting to send.` : 'Nothing waiting.'}
            </p>
            {sync.error && (
              <p role="alert" className="field-error">
                {sync.error.message}
              </p>
            )}
            <Button variant="primary" disabled={sync.isPending} onClick={() => sync.mutate()}>
              <RefreshCw size={16} aria-hidden="true" />
              {sync.isPending ? 'Syncing…' : 'Sync now'}
            </Button>
          </div>
        </Panel>
        <Panel title="Sleep and steps" subtitle="From Mi Fitness, through Android's Health Connect">
          <HealthSettings sync={sync} />
        </Panel>
        <Panel title="Reminders" subtitle="Once a day, and only when something is still missing">
          <ReminderSettings />
        </Panel>
        <Panel title="Pair again" subtitle="Only needed after a new token, certificate or PC address">
          <PairingForm sync={sync} />
        </Panel>
      </div>
    </>
  )
}
