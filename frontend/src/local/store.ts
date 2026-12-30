import { ApiError } from '../api/client'
import type {
  Analysis,
  DailyLog,
  DailyLogInput,
  Dashboard,
  Measurement,
  MeasurementInput,
  PlanExercise,
  Routine,
  RoutineInput,
  Schedule,
  Weekday,
  WeeklyAnalytics,
  Workout,
  WorkoutInput,
  WorkoutPage,
  WorkoutStatus,
} from '../api/contracts'
import { nameKey } from '../features/workouts/rest'
import { localDate } from '../utils/format'
import type { Db, Statement } from './db'
import {
  byDate,
  currentChange,
  dashboard,
  days,
  fillHealth,
  lastExercise,
  planFor,
  setDay,
  trainingDays,
  weekdays,
  weekly,
  withTotals,
  type HealthDay,
  type Records,
  type ScheduleChange,
} from './rules'

export type OpType = 'SAVE_WORKOUT' | 'SAVE_DAILY_LOG' | 'SAVE_BODY_METRIC' | 'SAVE_ROUTINE' | 'SAVE_SCHEDULE'
export type Fields = Record<string, unknown>
/** One change, in the shape POST /api/sync takes. */
export type Op = {
  id: string
  type: OpType
  occurredAt: string
  workoutId?: number
  clientId?: string
  date?: string
  body: Fields
  base: Fields | null
}
export type Reply = {
  generatedAt: string
  results: { id: string; status: 'APPLIED' | 'SUPERSEDED' | 'REJECTED'; fields: string[]; message: string | null }[]
  workouts: Workout[]
  workoutClientIds: Record<string, string>
  dailyLogs: DailyLog[]
  bodyMetrics: Measurement[]
  routines: Routine[]
  schedule: ScheduleChange[]
  goal: Dashboard['body']['goal']
  weekly: WeeklyAnalytics
  analysis: Analysis | null
}
/** A change the server refused, or fields where it kept a newer edit. */
export type Attention = { op: Op; status: 'SUPERSEDED' | 'REJECTED'; fields: string[]; message: string }
type OutboxRow = { seq: number; op: Op; sent: boolean }
export type State = Records & {
  goal?: Dashboard['body']['goal']
  weekly?: WeeklyAnalytics
  analysis?: Analysis
}
type Kind = 'workout' | 'log' | 'metric' | 'routine' | 'schedule' | 'goal' | 'weekly' | 'analysis'

const put = (kind: Kind, id: string, data: unknown): Statement => ({
  statement: 'INSERT OR REPLACE INTO records (kind, id, data) VALUES (?, ?, ?)',
  values: [kind, id, JSON.stringify(data)],
})

const isUuid = (id: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
const blankToNull = (text: string | null | undefined) => (text?.trim() ? text : null)
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

// The editable part of each record, always in one key order so equal values compare equal.

function workoutFields(workout: WorkoutInput): Fields {
  return {
    date: workout.date,
    workoutType: workout.workoutType,
    status: workout.status,
    notes: blankToNull(workout.notes),
    durationMinutes: workout.durationMinutes ?? null,
    exercises: [...(workout.exercises ?? [])]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(({ exerciseName, orderIndex, sets }) => ({
        exerciseName,
        orderIndex,
        sets: [...(sets ?? [])]
          .sort((a, b) => a.setNumber - b.setNumber)
          .map(({ setNumber, weightKg, reps, rir, warmup }) => ({
            setNumber,
            weightKg,
            reps,
            rir: rir ?? null,
            warmup: !!warmup,
          })),
      })),
  }
}
const logFields = (log: DailyLogInput): Fields => ({
  sleepMinutes: log.sleepMinutes ?? null,
  steps: log.steps ?? null,
  energy: log.energy ?? null,
  painNotes: blankToNull(log.painNotes),
  recoveryNotes: blankToNull(log.recoveryNotes),
  estimatedCalories: log.estimatedCalories ?? null,
  estimatedProteinGrams: log.estimatedProteinGrams ?? null,
})
const metricFields = (metric: MeasurementInput): Fields => ({
  date: metric.date,
  weightKg: metric.weightKg,
  waistCm: metric.waistCm ?? null,
  bodyFatPercentage: metric.bodyFatPercentage ?? null,
})

const routineFields = (routine: RoutineInput): Fields => ({
  name: routine.name.trim(),
  exercises: routine.exercises.map(({ name, sets, setPrescription, reps, rir, rest, notes }): PlanExercise => ({
    name: name.trim(),
    sets: sets ?? null,
    setPrescription: blankToNull(setPrescription),
    reps: blankToNull(reps),
    rir: blankToNull(rir),
    rest: blankToNull(rest),
    notes: blankToNull(notes),
  })),
  archived: !!routine.archived,
})
/** Each weekday is a field, so both sides can change different days. */
const scheduleFields = (schedule: ScheduleChange[]): Fields =>
  Object.fromEntries(weekdays.map((day) => [day, currentChange(schedule, day, '9999-12-31')?.routineId ?? null]))

/** The fields that differ, with their new values. */
export function changed(from: Fields | null, to: Fields): Fields {
  return Object.fromEntries(Object.entries(to).filter(([key, value]) => !same(from?.[key], value)))
}

/** The record a change belongs to: a workout or routine ID, or the day of a log or measurement. There is one schedule. */
export const targetOf = (op: Op) =>
  op.type === 'SAVE_SCHEDULE' ? 'week' : String(op.clientId ?? op.workoutId ?? op.date ?? op.body.date)
const sameRecord = (a: Op, b: Op) => a.type === b.type && targetOf(a) === targetOf(b)

/** Timestamps from the server have no zone, so ours must match to sort with them. */
function localDateTime(iso: string) {
  const at = new Date(iso)
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, -1)
}

function fieldsOf(state: State, type: OpType, target: string): Fields | null {
  if (type === 'SAVE_WORKOUT') {
    const workout = state.workouts.find((item) => String(item.id) === target)
    return workout ? workoutFields(workout) : null
  }
  if (type === 'SAVE_DAILY_LOG') {
    const log = state.dailyLogs.find((item) => item.date === target)
    return log ? logFields(log) : null
  }
  if (type === 'SAVE_ROUTINE') {
    const routine = state.routines.find((item) => item.id === target)
    return routine ? routineFields(routine) : null
  }
  if (type === 'SAVE_SCHEDULE') return scheduleFields(state.schedule)
  const metric = state.bodyMetrics.find((item) => item.date === target)
  return metric ? metricFields(metric) : null
}

/** Shows an unconfirmed change on top of the server's records, touching only the fields it changed. */
function overlay(state: State, op: Op) {
  const target = targetOf(op)
  const now = localDateTime(op.occurredAt)
  const stamps = { createdAt: now, updatedAt: now }
  const changes = changed(op.base, op.body)
  const upsert = <T extends object>(list: T[], isTarget: (item: T) => boolean, blank: object) => {
    const index = list.findIndex(isTarget)
    if (index < 0) list.push({ ...blank, ...op.body } as T)
    else list[index] = { ...list[index]!, ...changes }
    return list.at(index)!
  }
  if (op.type === 'SAVE_WORKOUT') {
    const workout = upsert(state.workouts, (item) => String(item.id) === target, { id: target, ...stamps })
    // Position is unique within a workout, which is all the screens need an ID for.
    workout.exercises = workout.exercises.map((exercise) => ({
      ...exercise,
      id: exercise.orderIndex,
      sets: exercise.sets.map((set) => ({ ...set, id: set.setNumber })),
    }))
  } else if (op.type === 'SAVE_DAILY_LOG') {
    const log = upsert(state.dailyLogs, (item) => item.date === target, { id: target, date: target, ...stamps })
    log.importedFields = log.importedFields?.filter((field) => !(field in changes))
  } else if (op.type === 'SAVE_ROUTINE') {
    const blank = { id: target, subtitle: null, warmup: [], guardrails: [], optional: [] }
    const routine = upsert(state.routines, (item) => item.id === target, blank)
    if ('name' in changes) routine.title = routine.name
  } else if (op.type === 'SAVE_SCHEDULE') {
    for (const [day, routine] of Object.entries(changes as Schedule))
      setDay(state.schedule, day as Weekday, routine, now.slice(0, 10))
  } else upsert(state.bodyMetrics, (item) => item.date === target, { id: target, ...stamps })
}

export class Store {
  private queue: Promise<unknown> = Promise.resolve()
  /** Awaited after each saved change. */
  onChange: () => Promise<void> = () => Promise.resolve()
  /**
   * Takes back what was handed to the background worker, and returns the changes it may have sent. Called before a
   * waiting change is edited: the server would ignore an edit sent under an ID it has already seen.
   */
  takeBack: () => Promise<string[]> = () => Promise.resolve([])
  constructor(private db: Db) {}

  /** Runs changes one at a time, so none works from stale records. */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work)
    this.queue = next.catch(() => {})
    return next
  }

  private async synced(): Promise<State> {
    const rows = await this.db.query<{ kind: Kind; data: string }>('SELECT kind, data FROM records')
    const of = <T>(kind: Kind) => rows.filter((row) => row.kind === kind).map((row) => JSON.parse(row.data) as T)
    return {
      workouts: of('workout'),
      dailyLogs: of('log'),
      bodyMetrics: of('metric'),
      routines: of('routine'),
      schedule: of('schedule'),
      goal: of<Dashboard['body']['goal']>('goal')[0],
      weekly: of<WeeklyAnalytics>('weekly')[0],
      analysis: of<Analysis>('analysis')[0],
    }
  }

  async outbox(): Promise<OutboxRow[]> {
    const rows = await this.db.query<{ seq: number; op: string; sent: number }>(
      'SELECT seq, op, sent FROM outbox ORDER BY seq',
    )
    return rows.map((row) => ({ seq: row.seq, op: JSON.parse(row.op) as Op, sent: !!row.sent }))
  }

  /** What the screens show: the server's records, then this phone's health readings, then waiting changes on top. */
  state(): Promise<State> {
    return this.exclusive(() => this.current())
  }

  private async current(): Promise<State> {
    const state = await this.synced()
    const { health } = await this.meta()
    if (health) state.dailyLogs = fillHealth(state.dailyLogs, JSON.parse(health) as HealthDay[])
    for (const { op } of await this.outbox()) overlay(state, op)
    // Again, because waiting changes can add or change workouts.
    return { ...state, workouts: withTotals(state.workouts) }
  }

  async meta(): Promise<Record<string, string>> {
    const rows = await this.db.query<{ key: string; value: string }>('SELECT key, value FROM meta')
    return Object.fromEntries(rows.map((row) => [row.key, row.value]))
  }

  setMeta(values: Record<string, string>) {
    return this.exclusive(() => this.db.write(this.metaStatements(values)))
  }

  /** Kept apart from the records and changes: the native code sends readings, and nobody typed them. */
  setHealth(days: HealthDay[]) {
    return this.setMeta({ health: JSON.stringify(days) })
  }

  private metaStatements(values: Record<string, string>): Statement[] {
    return Object.entries(values).map(([key, value]) => ({
      statement: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
      values: [key, value],
    }))
  }

  private async markSentByWorker() {
    const sent = await this.takeBack()
    const rows = (await this.outbox()).filter((row) => !row.sent && sent.includes(row.op.id))
    await this.db.write(
      rows.map((row) => ({ statement: 'UPDATE outbox SET sent = 1 WHERE seq = ?', values: [row.seq] })),
    )
    return sent
  }

  private async firstWaiting(): Promise<OutboxRow[]> {
    const first: OutboxRow[] = []
    for (const row of await this.outbox()) if (!first.some((earlier) => sameRecord(earlier.op, row.op))) first.push(row)
    // The schedule goes last, because the server must know a new routine before a day can hold it.
    const last = (row: OutboxRow) => Number(row.op.type === 'SAVE_SCHEDULE')
    return first.sort((a, b) => last(a) - last(b))
  }

  /** Leaves the waiting changes, and what the reminders need to know, with the background worker. */
  handOver(limit: number, give: (ops: Op[], state: State) => Promise<void>): Promise<void> {
    return this.exclusive(async () => {
      await this.markSentByWorker()
      const ops = (await this.firstWaiting()).slice(0, limit).map((row) => row.op)
      await give(ops, await this.current())
    })
  }

  /**
   * The oldest waiting change of each record. A later change to the same record waits for its answer, because what it
   * is compared with depends on that answer. They count as sent from here on: even without a reply, the server may
   * have them.
   */
  takeWaiting(limit: number): Promise<{ ops: Op[]; newlySent: string[] }> {
    return this.exclusive(async () => {
      const taken = (await this.firstWaiting()).slice(0, limit)
      const fresh = taken.filter((row) => !row.sent)
      await this.db.write(
        fresh.map((row) => ({ statement: 'UPDATE outbox SET sent = 1 WHERE seq = ?', values: [row.seq] })),
      )
      return { ops: taken.map((row) => row.op), newlySent: fresh.map((row) => row.op.id) }
    })
  }

  /** Undoes takeWaiting when no connection was made, so later edits still join the same change. */
  notSent(ids: string[]): Promise<void> {
    return this.exclusive(async () => {
      const sent = await this.markSentByWorker()
      const rows = await this.outbox()
      await this.db.write(
        rows
          .filter((row) => ids.includes(row.op.id) && !sent.includes(row.op.id))
          .flatMap((row) => {
            const later = rows.find((item) => item.seq > row.seq && sameRecord(item.op, row.op))
            const op = later ? { ...row.op, body: later.op.body, occurredAt: later.op.occurredAt } : row.op
            return [
              { statement: 'UPDATE outbox SET op = ?, sent = 0 WHERE seq = ?', values: [JSON.stringify(op), row.seq] },
              ...(later ? [{ statement: 'DELETE FROM outbox WHERE seq = ?', values: [later.seq] }] : []),
            ]
          }),
      )
    })
  }

  /** Settles the answered changes and takes the server's records, unless a newer reply was already taken. */
  acknowledge(reply: Reply): Promise<boolean> {
    return this.exclusive(async () => {
      const rows = await this.outbox()
      const statements: Statement[] = []
      let left = rows.length
      for (const result of reply.results) {
        const row = rows.find((item) => item.op.id === result.id)
        if (!row) continue
        left--
        statements.push({ statement: 'DELETE FROM outbox WHERE seq = ?', values: [row.seq] })
        const later = rows.find((item) => item.seq > row.seq && sameRecord(item.op, row.op))
        if (result.status === 'REJECTED' && later) {
          // The later edit contains this one too, so it is now the whole difference from what the server has.
          const op = { ...later.op, base: row.op.base }
          statements.push({
            statement: 'UPDATE outbox SET op = ? WHERE seq = ?',
            values: [JSON.stringify(op), later.seq],
          })
        } else if (result.status !== 'APPLIED') {
          const fields = result.status === 'SUPERSEDED' ? result.fields : Object.keys(changed(row.op.base, row.op.body))
          const undecided = fields.filter((field) => !later || same(later.op.body[field], row.op.body[field]))
          if (undecided.length)
            statements.push({
              statement: 'INSERT OR REPLACE INTO attention (id, data) VALUES (?, ?)',
              values: [
                row.op.id,
                JSON.stringify({
                  op: row.op,
                  status: result.status,
                  fields: undecided,
                  message: result.message ?? 'Refused by the server',
                } satisfies Attention),
              ],
            })
        }
      }
      const last = (await this.meta()).generatedAt
      if (!last || Date.parse(reply.generatedAt) >= Date.parse(last))
        statements.push(
          { statement: 'DELETE FROM records', values: [] },
          ...reply.workouts.map((item) => {
            // Workouts created here keep their first ID, so open screens and links stay valid.
            const id = reply.workoutClientIds[String(item.id)] ?? item.id
            return put('workout', String(id), { ...item, id })
          }),
          ...reply.dailyLogs.map((item) => put('log', item.date, item)),
          ...reply.bodyMetrics.map((item) => put('metric', item.date, item)),
          ...reply.routines.map((item) => put('routine', item.id, item)),
          ...reply.schedule.map((item, index) => put('schedule', String(index), item)),
          put('goal', '', reply.goal),
          put('weekly', '', reply.weekly),
          ...(reply.analysis ? [put('analysis', '', reply.analysis)] : []),
          ...this.metaStatements({ generatedAt: reply.generatedAt, lastSync: reply.generatedAt }),
        )
      await this.db.write(statements)
      return left > 0
    })
  }

  async attention(): Promise<(Attention & { current: Fields | null })[]> {
    const rows = await this.db.query<{ data: string }>('SELECT data FROM attention')
    const state = await this.state()
    return rows
      .map((row) => JSON.parse(row.data) as Attention)
      .sort((a, b) => (a.op.occurredAt < b.op.occurredAt ? -1 : 1))
      .map((item) => ({ ...item, current: fieldsOf(state, item.op.type, targetOf(item.op)) }))
  }

  /** "Use mine" saves the phone's values again as a new edit; "Discard" drops them. */
  async resolve(item: Attention, useMine: boolean) {
    await this.exclusive(async () => {
      await this.markSentByWorker()
      const done = { statement: 'DELETE FROM attention WHERE id = ?', values: [item.op.id] }
      const mine = Object.fromEntries(item.fields.map((field) => [field, item.op.body[field]]))
      // Keeping an edit to a routine that was deleted on the server brings the routine back.
      if (item.op.type === 'SAVE_ROUTINE') mine.archived = item.op.body.archived
      let target = targetOf(item.op)
      const exists = fieldsOf(await this.current(), item.op.type, target)
      // The server no longer has the workout, so it is saved as a new one.
      if (!exists && !isUuid(target) && item.op.type === 'SAVE_WORKOUT') target = crypto.randomUUID()
      const change = useMine ? await this.change(item.op.type, target, exists ? mine : item.op.body) : []
      await this.db.write([...change, done])
    })
    await this.onChange()
  }

  /** Adds the new values to the record's waiting change, or queues a new one if that may have been sent. */
  private async change(type: OpType, target: string, changes: Fields): Promise<Statement[]> {
    const pending = (await this.outbox()).filter((row) => row.op.type === type && targetOf(row.op) === target).at(-1)
    const base = pending?.op.body ?? fieldsOf(await this.synced(), type, target)
    // A day that only has health readings is still new to the server, so what was not typed is sent as blank.
    const blank = type === 'SAVE_DAILY_LOG' ? logFields({} as DailyLogInput) : {}
    const body = { ...(base ?? blank), ...changes }
    if (!Object.keys(changes).length || (base && !Object.keys(changed(base, body)).length)) return []
    const occurredAt = new Date().toISOString()
    if (pending && !pending.sent)
      return [
        {
          statement: 'UPDATE outbox SET op = ? WHERE seq = ?',
          values: [JSON.stringify({ ...pending.op, body, occurredAt }), pending.seq],
        },
      ]
    const op: Op = { id: crypto.randomUUID(), type, occurredAt, body, base }
    if (type === 'SAVE_DAILY_LOG') op.date = target
    if (type === 'SAVE_ROUTINE') op.clientId = target
    if (type === 'SAVE_WORKOUT') {
      if (isUuid(target)) op.clientId = target
      else op.workoutId = Number(target)
    }
    return [{ statement: 'INSERT INTO outbox (op) VALUES (?)', values: [JSON.stringify(op)] }]
  }

  /**
   * @param started the record as the form first showed it. Only differences from it count as changes, so a sync that
   *   arrives while a form is open is not undone by saving the form.
   */
  private async save(
    type: OpType,
    target: string,
    input: Fields,
    started: Fields | null,
    allowed: (current: Fields | null) => void = () => {},
  ) {
    await this.exclusive(async () => {
      await this.markSentByWorker()
      const current = fieldsOf(await this.current(), type, target)
      allowed(current)
      const from = started ?? current
      await this.db.write(await this.change(type, target, current && from ? changed(from, input) : input))
    })
    await this.onChange()
  }

  /** Answers the same paths as the backend's /api. */
  async handle(path: string, method: string, body?: unknown, base?: unknown): Promise<unknown> {
    const url = new URL(path, 'http://phone')
    const [root, id, sub] = url.pathname.split('/').slice(1).map(decodeURIComponent)
    if (method === 'GET') return this.read(root!, id, url.searchParams)

    if (root === 'workouts' && method === 'POST') {
      const input = body as WorkoutInput & { clientId?: string }
      const created = input.clientId ?? crypto.randomUUID()
      await this.save('SAVE_WORKOUT', created, workoutFields(input), null)
      return this.workout(created)
    }
    if (root === 'workouts' && id && sub === 'status') {
      const current = workoutFields(await this.workout(id))
      const status = (body as { status: WorkoutStatus }).status
      await this.save('SAVE_WORKOUT', id, { ...current, status }, current)
      return this.workout(id)
    }
    if (root === 'workouts' && id) {
      const details = workoutFields(body as WorkoutInput)
      // As on the server, the status has its own path.
      delete details.status
      await this.save('SAVE_WORKOUT', id, details, base ? workoutFields(base as WorkoutInput) : null, (current) => {
        if (!current) throw new ApiError(404, 'Workout not found')
        if (current.status === 'COMPLETED' && sub !== 'correction')
          throw new ApiError(409, 'Cannot update a workout that is already completed')
      })
      return this.workout(id)
    }
    if (root === 'daily-logs' && id) {
      const input = logFields(body as DailyLogInput)
      // A form opened on a day without a log started from blank fields.
      const started = base === undefined ? null : logFields((base ?? {}) as DailyLogInput)
      await this.save('SAVE_DAILY_LOG', id, input, started)
      return (await this.state()).dailyLogs.find((item) => item.date === id)
    }
    if (root === 'body-metrics') {
      const input = metricFields(body as MeasurementInput)
      const date = String(input.date)
      const started = id ? metricFields(base as MeasurementInput) : null
      await this.save('SAVE_BODY_METRIC', date, input, started, (current) => {
        if (id && !current) throw new ApiError(404, `No measurement for ${date}`)
        if (!id && current) throw new ApiError(409, `Body metric already exists for date: ${date}`)
      })
      return (await this.state()).bodyMetrics.find((item) => item.date === date)
    }
    if (root === 'routines' && id) {
      const input = routineFields(body as RoutineInput)
      const { routines, schedule } = await this.state()
      const key = nameKey(String(input.name))
      if (!input.archived) {
        if (!key || key === 'rest') throw new ApiError(400, 'Choose another name for this routine')
        if (routines.some((item) => !item.archived && item.id !== id && nameKey(item.name) === key))
          throw new ApiError(400, 'You already have a routine with this name')
      }
      await this.save('SAVE_ROUTINE', id, input, base ? routineFields(base as RoutineInput) : null)
      if (input.archived) {
        const week = Object.entries(scheduleFields(schedule)).filter(([, routine]) => routine === id)
        if (week.length)
          await this.save('SAVE_SCHEDULE', 'week', Object.fromEntries(week.map(([day]) => [day, null])), null)
      }
      return (await this.state()).routines.find((item) => item.id === id)
    }
    if (root === 'schedule') {
      await this.save('SAVE_SCHEDULE', 'week', body as Fields, null)
      return scheduleFields((await this.state()).schedule)
    }
    throw new ApiError(404, 'This is not available on the phone.')
  }

  private async workout(id: string): Promise<Workout> {
    const found = (await this.state()).workouts.find((item) => String(item.id) === id)
    if (!found) throw new ApiError(404, 'Workout not found')
    return found
  }

  private async read(root: string, id: string | undefined, query: URLSearchParams): Promise<unknown> {
    const state = await this.state()
    const notFound = (what: string) => new ApiError(404, `${what} not found`)
    const from = query.get('from')
    const to = query.get('to')
    /** A range is oldest first and a full list newest first, as on the server. */
    const list = <T extends { date: string; createdAt: string }>(items: T[]) =>
      from && to
        ? items.filter((item) => item.date >= from && item.date <= to).sort(byDate)
        : [...items].sort(byDate).reverse()

    if (root === 'dashboard') {
      if (!state.goal) throw notFound('Synced data')
      return dashboard(state, state.goal, localDate())
    }
    if (root === 'days') return days(state, from!, to!, localDate())
    if (root === 'analytics' && id === 'training-days') return trainingDays(state.workouts, from!, to!)
    if (root === 'analytics') {
      if (!state.weekly) throw notFound('Weekly summary')
      // Only the verdict is the server's.
      return { ...state.weekly, ...weekly(state, localDate()), syncedAt: (await this.meta()).lastSync }
    }
    if (root === 'ai-analysis') {
      if (!state.analysis) throw notFound('Analysis')
      return state.analysis
    }
    if (root === 'training-plans') {
      const plan = planFor(state, id!, query.get('workoutType'))
      if (!plan) throw notFound('Training plan')
      return plan
    }
    if (root === 'routines')
      return state.routines.sort((a, b) => (nameKey(a.name) < nameKey(b.name) ? -1 : 1)) satisfies Routine[]
    if (root === 'schedule') return scheduleFields(state.schedule)
    if (root === 'body-metrics') return list(state.bodyMetrics)
    if (root === 'daily-logs') {
      if (!id) return list(state.dailyLogs)
      const log = state.dailyLogs.find((item) => item.date === id)
      if (!log) throw notFound('Daily log')
      return log
    }
    if (root === 'workouts') {
      if (!id) return list(state.workouts)
      if (id === 'last-exercise') {
        const found = lastExercise(state.workouts, query.get('name')!, query.get('before')!, query.get('excludeId'))
        if (!found) throw notFound('Exercise')
        return found
      }
      if (id === 'page') {
        const page = Number(query.get('page'))
        const pageSize = Number(query.get('size'))
        const all = list(state.workouts)
        return {
          workouts: all.slice(page * pageSize, (page + 1) * pageSize),
          page,
          pageSize,
          totalElements: all.length,
          totalPages: Math.ceil(all.length / pageSize),
        } satisfies WorkoutPage
      }
      return this.workout(id)
    }
    throw new ApiError(404, 'This is not available on the phone.')
  }
}
