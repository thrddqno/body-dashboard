import { ApiError } from '../api/client'
import type {
  Activity,
  ActivityInput,
  Analysis,
  DailyLog,
  DailyLogInput,
  Dashboard,
  DayReason,
  MissedReason,
  Habits,
  HabitTargets,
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
  WorkoutMove,
  WorkoutStatus,
} from '../api/contracts'
import { weekdays } from '../api/contracts'
import { nameKey } from '../features/workouts/rest'
import { localDate } from '../utils/format'
import type { Db, Statement } from './db'
import {
  byDate,
  currentChange,
  dashboard,
  days,
  dayTrends,
  fillHealth,
  lastExercise,
  planFor,
  setDay,
  sleepTiming,
  trainingDays,
  usual,
  weekly,
  withTotals,
  type HealthDay,
  type Records,
  type ScheduleChange,
  typeToMove,
  weekOf,
} from './rules'

type SaveType =
  | 'SAVE_WORKOUT'
  | 'SAVE_DAILY_LOG'
  | 'SAVE_BODY_METRIC'
  | 'SAVE_ROUTINE'
  | 'SAVE_SCHEDULE'
  | 'SAVE_MOVE'
  | 'SAVE_MISSED_REASON'
  | 'SAVE_ACTIVITY'
export type OpType = SaveType | 'DELETE_WORKOUT' | 'DELETE_BODY_METRIC'
export type Fields = Record<string, unknown>
/** One change, in the shape POST /api/sync takes. */
export type Op = {
  id: string
  type: OpType
  occurredAt: string
  workoutId?: number
  clientId?: string
  date?: string
  /** Empty for a deletion. */
  body: Fields
  /** For a deletion, the version that was on screen. */
  base: Fields | null
}
export type Reply = {
  generatedAt: string
  results: { id: string; status: 'APPLIED' | Attention['status']; fields: string[]; message: string | null }[]
  workouts: Workout[]
  workoutClientIds: Record<string, string>
  /** Missing from a server that cannot delete yet. */
  deletedWorkouts?: string[]
  dailyLogs: DailyLog[]
  bodyMetrics: Measurement[]
  routines: Routine[]
  schedule: ScheduleChange[]
  /** Missing from a server that cannot move workouts yet. */
  workoutMoves?: WorkoutMove[]
  /** Missing from a server that does not keep reasons yet. */
  missedReasons?: DayReason[]
  /** Missing from a server that does not keep activities yet. */
  activities?: Activity[]
  goal: Dashboard['body']['goal']
  weekly: WeeklyAnalytics
  analysis: Analysis | null
  /** Missing from a server that does not find habits yet. */
  habits?: Habits
  habitTargets?: HabitTargets[]
}
/**
 * A change the server refused, fields where it kept a newer edit, or an edit to a record that was deleted there. A
 * superseded deletion waits, because the record has an edit it did not know about.
 */
export type Attention = { op: Op; status: 'SUPERSEDED' | 'REJECTED' | 'DELETED'; fields: string[]; message: string }
type OutboxRow = { seq: number; op: Op; sent: boolean }
export type State = Records & {
  goal?: Dashboard['body']['goal']
  weekly?: WeeklyAnalytics
  analysis?: Analysis
  habits?: Habits
  habitTargets: HabitTargets[]
}
type Kind =
  | 'workout'
  | 'log'
  | 'metric'
  | 'routine'
  | 'schedule'
  | 'move'
  | 'missedReason'
  | 'activity'
  | 'goal'
  | 'weekly'
  | 'analysis'
  | 'habits'
  | 'habitTargets'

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
  sleepStart: log.sleepStart ?? null,
  wakeTime: log.wakeTime ?? null,
  lateReason: log.lateReason ?? null,
})
const metricFields = (metric: MeasurementInput): Fields => ({
  date: metric.date,
  weightKg: metric.weightKg,
  waistCm: metric.waistCm ?? null,
  bodyFatPercentage: metric.bodyFatPercentage ?? null,
})

const activityFields = (activity: ActivityInput & { deleted?: boolean }): Fields => ({
  date: activity.date,
  name: activity.name.trim(),
  minutes: activity.minutes ?? null,
  note: blankToNull(activity.note),
  deleted: !!activity.deleted,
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

/** The record a change belongs to: the ID of a workout, routine or activity, or the day of a log, a measurement, a missed workout or one that moves. There is one schedule. */
export const targetOf = (op: Op) =>
  op.type === 'SAVE_SCHEDULE' ? 'week' : String(op.clientId ?? op.workoutId ?? op.date ?? op.body.date)
export const isDeletion = (op: Op) => op.type.startsWith('DELETE_')
/** The change that saves the same kind of record. */
const saveType = (op: Op) => op.type.replace('DELETE_', 'SAVE_') as SaveType
/** The same for every change to one record. */
export const recordOf = (op: Op) => `${saveType(op)} ${targetOf(op)}`
const sameRecord = (a: Op, b: Op) => recordOf(a) === recordOf(b)

/** Timestamps from the server have no zone, so ours must match to sort with them. */
function localDateTime(iso: string) {
  const at = new Date(iso)
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, -1)
}

function fieldsOf(state: State, type: SaveType, target: string): Fields | null {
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
  if (type === 'SAVE_MOVE') {
    const move = state.moves.find((item) => item.fromDate === target)
    return move ? { to: move.toDate } : null
  }
  if (type === 'SAVE_ACTIVITY') {
    const activity = state.activities.find((item) => item.id === target)
    return activity ? activityFields(activity) : null
  }
  if (type === 'SAVE_MISSED_REASON') {
    const missed = state.missedReasons.find((item) => item.date === target)
    return missed ? { reason: missed.reason } : null
  }
  const metric = state.bodyMetrics.find((item) => item.date === target)
  return metric ? metricFields(metric) : null
}

/** Shows an unconfirmed change on top of the server's records, touching only the fields it changed. */
function overlay(state: State, op: Op) {
  const target = targetOf(op)
  if (op.type === 'DELETE_WORKOUT') {
    state.workouts = state.workouts.filter((item) => String(item.id) !== target)
    return
  }
  if (op.type === 'DELETE_BODY_METRIC') {
    state.bodyMetrics = state.bodyMetrics.filter((item) => item.date !== target)
    return
  }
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
  } else if (op.type === 'SAVE_MOVE') {
    // Moved and undone before it was sent, so there is nothing to change.
    if (!('to' in changes)) return
    state.moves = state.moves.filter((item) => item.fromDate !== target)
    const workoutType = typeToMove(state, target)
    if (changes.to && workoutType) state.moves.push({ fromDate: target, toDate: changes.to as string, workoutType })
  } else if (op.type === 'SAVE_MISSED_REASON')
    upsert(state.missedReasons, (item) => item.date === target, { date: target })
  else if (op.type === 'SAVE_ACTIVITY') upsert(state.activities, (item) => item.id === target, { id: target })
  else upsert(state.bodyMetrics, (item) => item.date === target, { id: target, ...stamps })
}

const settled = (op: Op): Statement => ({ statement: 'DELETE FROM attention WHERE id = ?', values: [op.id] })

function queue(type: OpType, target: string, body: Fields, base: Fields | null, occurredAt: string): Statement {
  const op: Op = { id: crypto.randomUUID(), type, occurredAt, body, base }
  if (['SAVE_DAILY_LOG', 'DELETE_BODY_METRIC', 'SAVE_MOVE', 'SAVE_MISSED_REASON'].includes(type)) op.date = target
  if (type === 'SAVE_ROUTINE' || type === 'SAVE_ACTIVITY') op.clientId = target
  if (type === 'SAVE_WORKOUT' || type === 'DELETE_WORKOUT') {
    if (isUuid(target)) op.clientId = target
    else op.workoutId = Number(target)
  }
  return { statement: 'INSERT INTO outbox (op) VALUES (?)', values: [JSON.stringify(op)] }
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
  /** Gives a restored workout its photo. The copy under the old ID is removed later. */
  copyPhoto: (from: string, to: string) => Promise<void> = () => Promise.resolve()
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
      moves: of('move'),
      missedReasons: of('missedReason'),
      activities: of('activity'),
      goal: of<Dashboard['body']['goal']>('goal')[0],
      weekly: of<WeeklyAnalytics>('weekly')[0],
      analysis: of<Analysis>('analysis')[0],
      habits: of<Habits>('habits')[0],
      habitTargets: of('habitTargets'),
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
    // The schedule goes last, because the server must know a new routine before a day can hold it. A move made after
    // that change goes after it, because it may only be allowed in the new week.
    const schedule = first.find((row) => row.op.type === 'SAVE_SCHEDULE')
    const last = (row: OutboxRow) =>
      Number(row === schedule || (row.op.type === 'SAVE_MOVE' && schedule != null && row.seq > schedule.seq))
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
            const next = rows.find((item) => item.seq > row.seq && sameRecord(item.op, row.op))
            // A deletion stays its own change.
            const later = next && !isDeletion(next.op) && !isDeletion(row.op) ? next : undefined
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
      const deleted = new Set(reply.deletedWorkouts)
      let left = rows.length
      for (const result of reply.results) {
        const row = rows.find((item) => item.op.id === result.id)
        if (!row) continue
        left--
        statements.push({ statement: 'DELETE FROM outbox WHERE seq = ?', values: [row.seq] })
        const later = rows.find((item) => item.seq > row.seq && sameRecord(item.op, row.op))
        if (result.status === 'APPLIED') {
          if (row.op.type === 'DELETE_WORKOUT') deleted.add(targetOf(row.op))
        } else if (result.status !== 'SUPERSEDED' && later) {
          // The later edit contains this one too, so it is now the whole difference from what the server has.
          const op = { ...later.op, base: row.op.base }
          statements.push({
            statement: 'UPDATE outbox SET op = ? WHERE seq = ?',
            values: [JSON.stringify(op), later.seq],
          })
        } else if (!later || !(isDeletion(later.op) || isDeletion(row.op))) {
          // Otherwise the later deletion, or the new weigh-in after one, already decides.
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
          ...(reply.workoutMoves ?? []).map((item) => put('move', item.fromDate, item)),
          ...(reply.missedReasons ?? []).map((item) => put('missedReason', item.date, item)),
          ...(reply.activities ?? []).map((item) => put('activity', item.id, item)),
          put('goal', '', reply.goal),
          put('weekly', '', reply.weekly),
          ...(reply.analysis ? [put('analysis', '', reply.analysis)] : []),
          ...(reply.habits ? [put('habits', '', reply.habits)] : []),
          ...(reply.habitTargets ?? []).map((item) => put('habitTargets', item.startsOn, item)),
          ...this.metaStatements({ generatedAt: reply.generatedAt, lastSync: reply.generatedAt }),
          // A deletion that waited has nothing left to decide once the record is gone.
          ...(await this.waitingAttention())
            .filter(({ op }) => op.type === 'DELETE_WORKOUT' || op.type === 'DELETE_BODY_METRIC')
            .filter(({ op }) => {
              const target = targetOf(op)
              return op.type === 'DELETE_WORKOUT'
                ? !reply.workouts.some(({ id }) => String(reply.workoutClientIds[String(id)] ?? id) === target)
                : !reply.bodyMetrics.some(({ date }) => date === target)
            })
            .map(({ op }) => settled(op)),
        )
      if (deleted.size) statements.push(await this.rememberDeleted(deleted))
      await this.db.write(statements)
      return left > 0
    })
  }

  private async waitingAttention() {
    const rows = await this.db.query<{ data: string }>('SELECT data FROM attention')
    return rows.map((row) => JSON.parse(row.data) as Attention)
  }

  async attention(): Promise<(Attention & { current: Fields | null })[]> {
    const items = await this.waitingAttention()
    const state = await this.state()
    return items
      .sort((a, b) => (a.op.occurredAt < b.op.occurredAt ? -1 : 1))
      .map((item) => ({ ...item, current: fieldsOf(state, saveType(item.op), targetOf(item.op)) }))
  }

  /** Adds to the deleted workouts, whose photos can go. */
  private async rememberDeleted(ids: Iterable<string>): Promise<Statement> {
    const known = JSON.parse((await this.meta()).deletedWorkouts ?? '[]') as string[]
    return this.metaStatements({ deletedWorkouts: JSON.stringify([...new Set([...known, ...ids])]) })[0]!
  }

  /**
   * Which of these photos belong to a deleted workout. Never one that still waits for a decision or an answer, and
   * never one that is merely missing, such as after the server was restored from a backup.
   */
  photosToRemove(ids: string[]): Promise<string[]> {
    return this.exclusive(async () => {
      const deleted = JSON.parse((await this.meta()).deletedWorkouts ?? '[]') as string[]
      const { workouts } = await this.current()
      const changes = [...(await this.outbox()), ...(await this.waitingAttention())].map(({ op }) => targetOf(op))
      const kept = new Set([...workouts.map((item) => String(item.id)), ...changes])
      return ids.filter((id) => deleted.includes(id) && !kept.has(id))
    })
  }

  /**
   * "Use mine" saves the phone's values again as a new edit; "Discard" drops them. For a deletion that waits, mine is
   * deleting. For a record deleted on the server, mine is restoring it as a new record.
   */
  async resolve(item: Attention & { current: Fields | null }, useMine: boolean) {
    await this.exclusive(async () => {
      await this.markSentByWorker()
      const done = settled(item.op)
      const type = saveType(item.op)
      if (isDeletion(item.op)) {
        const change = useMine && item.current ? await this.remove(type, targetOf(item.op), item.current) : []
        await this.db.write([...change, done])
        return
      }
      const mine = Object.fromEntries(item.fields.map((field) => [field, item.op.body[field]]))
      // Keeping an edit to a routine that was deleted on the server brings the routine back.
      if (type === 'SAVE_ROUTINE') mine.archived = item.op.body.archived
      let target = targetOf(item.op)
      const exists = fieldsOf(await this.current(), type, target)
      // The server had this workout and no longer does, so it is saved as a new one.
      const gone = item.status === 'DELETED' || item.op.base || !isUuid(target)
      if (useMine && !exists && gone && type === 'SAVE_WORKOUT') {
        target = crypto.randomUUID()
        await this.copyPhoto(targetOf(item.op), target)
      }
      // The server compares a weigh-in's time with the deletion, and this phone's clock may be behind.
      const after = item.status === 'DELETED' ? (await this.meta()).generatedAt : undefined
      const change = useMine ? await this.change(type, target, exists ? mine : item.op.body, after) : []
      await this.db.write([...change, done])
    })
    await this.onChange()
  }

  private async waitingFor(type: SaveType, target: string) {
    return (await this.outbox()).filter((row) => recordOf(row.op) === `${type} ${target}`)
  }

  /** What the server has once these changes are applied. */
  private async known(type: SaveType, target: string, waiting: OutboxRow[]): Promise<Fields | null> {
    const last = waiting.at(-1)?.op
    if (last) return isDeletion(last) ? null : last.body
    return fieldsOf(await this.synced(), type, target)
  }

  /**
   * Hides the record at once. The server hears of it unless it never had the record.
   * @param seen the version on screen when it was deleted
   */
  private async remove(type: SaveType, target: string, seen: Fields): Promise<Statement[]> {
    const current = fieldsOf(await this.current(), type, target)
    if (!current) return []
    if (!same(current, seen)) {
      const record = type === 'SAVE_WORKOUT' ? 'workout' : 'measurement'
      throw new ApiError(409, `This ${record} was changed after you opened it. Check it, then delete it again.`)
    }
    const waiting = await this.waitingFor(type, target)
    const unsent = waiting.at(-1)?.sent === false ? waiting.pop() : undefined
    const base = await this.known(type, target, waiting)
    return [
      ...(unsent ? [{ statement: 'DELETE FROM outbox WHERE seq = ?', values: [unsent.seq] }] : []),
      ...(base
        ? [queue(type.replace('SAVE_', 'DELETE_') as OpType, target, {}, base, new Date().toISOString())]
        : type === 'SAVE_WORKOUT'
          ? [await this.rememberDeleted([target])]
          : []),
      // Earlier questions about this record are answered by deleting it.
      ...(await this.waitingAttention())
        .filter(({ op }) => recordOf(op) === `${type} ${target}`)
        .map(({ op }) => settled(op)),
    ]
  }

  /**
   * Adds the new values to the record's waiting change, or queues a new one if that may have been sent.
   * @param after the change is dated no earlier than this
   */
  private async change(type: SaveType, target: string, changes: Fields, after?: string): Promise<Statement[]> {
    const waiting = await this.waitingFor(type, target)
    const pending = waiting.at(-1)
    const base = await this.known(type, target, waiting)
    // A day that only has health readings is still new to the server, so what was not typed is sent as blank.
    const blank = type === 'SAVE_DAILY_LOG' ? logFields({} as DailyLogInput) : {}
    const body = { ...(base ?? blank), ...changes }
    if (!Object.keys(changes).length || (base && !Object.keys(changed(base, body)).length)) return []
    const occurredAt = new Date(Math.max(Date.now(), after ? Date.parse(after) : 0)).toISOString()
    if (pending && !pending.sent && !isDeletion(pending.op))
      return [
        {
          statement: 'UPDATE outbox SET op = ? WHERE seq = ?',
          values: [JSON.stringify({ ...pending.op, body, occurredAt }), pending.seq],
        },
      ]
    return [queue(type, target, body, base, occurredAt)]
  }

  /**
   * @param started the record as the form first showed it. Only differences from it count as changes, so a sync that
   *   arrives while a form is open is not undone by saving the form.
   */
  private async save(
    type: SaveType,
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

    if (method === 'DELETE' && id && (root === 'workouts' || root === 'body-metrics')) {
      const workout = root === 'workouts'
      const seen = workout ? workoutFields(body as WorkoutInput) : metricFields(body as MeasurementInput)
      await this.exclusive(async () => {
        await this.markSentByWorker()
        await this.db.write(
          await this.remove(workout ? 'SAVE_WORKOUT' : 'SAVE_BODY_METRIC', workout ? id : String(seen.date), seen),
        )
      })
      await this.onChange()
      return
    }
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
    if (root === 'workout-moves' && id) {
      const { to } = method === 'DELETE' ? { to: null } : (body as { to: string })
      const { start, end } = weekOf(id)
      const week = days(await this.state(), start, end, localDate())
      const from = week.find((item) => item.date === id)
      if (to) {
        if (from?.canMoveTo !== to) throw new ApiError(400, 'This workout can no longer move to that day.')
      } else if (!from?.movedTo) return
      else if (week.find((item) => item.date === from.movedTo)?.status === 'DONE')
        throw new ApiError(400, 'The moved workout is already done, so the move stays.')
      await this.save('SAVE_MOVE', id, { to }, null)
      return (await this.state()).moves.find((item) => item.fromDate === id)
    }
    if (root === 'activities' && id) {
      if (method === 'DELETE') {
        if ((await this.state()).activities.some((item) => item.id === id))
          await this.save('SAVE_ACTIVITY', id, { deleted: true }, null)
        return
      }
      await this.save('SAVE_ACTIVITY', id, activityFields(body as ActivityInput), null)
      return (await this.state()).activities.find((item) => item.id === id)
    }
    if (root === 'missed-reasons' && id) {
      const { reason } = body as { reason: MissedReason | null }
      if (reason && days(await this.state(), id, id, localDate())[0]?.status !== 'MISSED')
        throw new ApiError(400, 'This day is not a missed workout.')
      await this.save('SAVE_MISSED_REASON', id, { reason }, null)
      return { date: id, reason }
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
    if (root === 'analytics' && id === 'sleep-timing') return sleepTiming(state.dailyLogs, from!, to!, localDate())
    if (root === 'analytics' && id === 'usual') return usual(state.dailyLogs, query.get('date')!)
    if (root === 'analytics' && id === 'trends') return dayTrends(state, query.get('date')!)
    if (root === 'analytics') {
      if (!state.weekly) throw notFound('Weekly summary')
      // Only the verdict is the server's, and it is about the current week.
      const date = query.get('date')
      return {
        ...(date ? {} : state.weekly),
        ...weekly(state, date ?? localDate(), localDate()),
        syncedAt: (await this.meta()).lastSync,
      }
    }
    if (root === 'ai-analysis') {
      if (!state.analysis) throw notFound('Analysis')
      return state.analysis
    }
    if (root === 'habits') {
      if (id === 'targets') return state.habitTargets
      // As last synced. The phone does not find habits itself.
      if (!state.habits) throw notFound('Habits')
      return state.habits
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
      return this.workout(id)
    }
    throw new ApiError(404, 'This is not available on the phone.')
  }
}
