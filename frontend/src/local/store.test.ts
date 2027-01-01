import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  DailyLog,
  Dashboard,
  DashboardDay,
  Measurement,
  Routine,
  Schedule,
  TrainingPlan,
  Workout,
  WorkoutInput,
} from '../api/contracts'
import { localDate, shiftDate } from '../utils/format'
import { schema, type Db } from './db'
import { Store, type Op, type Reply } from './store'
import { applySavedReply, changesText, countChanges, notSentCode, pending, readPairingCode, syncOnce } from './sync'

function memoryDb(): Db {
  const { DatabaseSync: Sqlite } = process.getBuiltinModule('node:sqlite')
  const db: DatabaseSync = new Sqlite(':memory:')
  db.exec(schema)
  return {
    query: async <T>(sql: string, values: unknown[] = []) => db.prepare(sql).all(...(values as string[])) as T[],
    write: async (statements) => {
      db.exec('BEGIN')
      try {
        for (const item of statements) db.prepare(item.statement).run(...(item.values as string[]))
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}

const day = '2026-01-05'
const server = { url: 'https://server.test:4175', token: 'x'.repeat(32), certificate: 'a'.repeat(64) }
const bench = (reps: number) => ({
  exerciseName: 'Bench Press',
  orderIndex: 1,
  sets: [{ setNumber: 1, weightKg: 50, reps, rir: null, warmup: false }],
})
const session: WorkoutInput = {
  date: day,
  workoutType: 'UPPER_A',
  status: 'PLANNED',
  notes: null,
  exercises: [bench(8)],
}
const serverWorkout = (over: Partial<Workout> = {}) =>
  ({ ...session, id: 7, createdAt: `${day}T08:00:00`, updatedAt: `${day}T08:00:00`, ...over }) as Workout
const serverLog = (over: Partial<DailyLog> = {}) => ({
  id: 3,
  date: day,
  sleepMinutes: null,
  steps: null,
  energy: null,
  painNotes: null,
  recoveryNotes: null,
  estimatedCalories: null,
  estimatedProteinGrams: null,
  createdAt: '',
  updatedAt: '',
  ...over,
})
const blankLog = { ...serverLog(), id: undefined, date: undefined }

const routine = (id: string, name: string, over: Partial<Routine> = {}): Routine => ({
  id,
  name,
  title: name,
  subtitle: null,
  warmup: [],
  exercises: [],
  guardrails: ['Keep 1-3 reps in reserve.'],
  optional: [],
  archived: false,
  ...over,
})

let store: Store
let clock: number
beforeEach(() => {
  store = new Store(memoryDb())
  clock = 0
})

function reply(over: Partial<Reply> = {}): Reply {
  return {
    generatedAt: new Date(Date.UTC(2026, 0, 5, 0, 0, clock++)).toISOString(),
    results: [],
    workouts: [],
    workoutClientIds: {},
    dailyLogs: [],
    bodyMetrics: [],
    routines: [routine('r1', 'UPPER_A'), routine('r2', 'LOWER_A')],
    schedule: [{ dayOfWeek: 'MONDAY', startsOn: '1970-01-01', routineId: 'r1' }],
    goal: { stage1TargetKg: 82 } as Dashboard['body']['goal'],
    weekly: { period: { start: day, end: day } } as Reply['weekly'],
    analysis: null,
    ...over,
  }
}
const answer = (op: Op, status: Reply['results'][number]['status'] = 'APPLIED', fields: string[] = []) => ({
  id: op.id,
  status,
  fields,
  message: status === 'REJECTED' ? 'steps must be greater than or equal to 0' : null,
})
const get = <T>(path: string) => store.handle(path, 'GET') as Promise<T>
const ops = async () => (await store.outbox()).map((row) => row.op)
const take = async () => (await store.takeWaiting(100)).ops[0]!
const saveLog = (log: Partial<DailyLog>, base?: unknown) =>
  store.handle(`/daily-logs/${day}`, 'PUT', { ...blankLog, ...log }, base) as Promise<DailyLog>

describe('routines on the phone', () => {
  const id = '22222222-2222-4222-8222-222222222222'
  const push = { name: 'Push day', exercises: [], archived: false }
  const monday = '/training-plans/2030-01-07'
  beforeEach(() => store.acknowledge(reply()))

  it('makes a routine and puts it on a day offline, and sends the routine first', async () => {
    await store.handle('/schedule', 'PUT', { MONDAY: 'r2' })
    await store.handle(`/routines/${id}`, 'PUT', push)
    await store.handle('/schedule', 'PUT', { MONDAY: id })
    expect(await get<TrainingPlan>(monday)).toMatchObject({ workoutType: 'Push day', title: 'Push day' })
    expect(await get<TrainingPlan>(`/training-plans/${day}`)).toMatchObject({ workoutType: 'UPPER_A' })

    const { ops } = await store.takeWaiting(100)
    expect(ops.map((op) => op.type)).toEqual(['SAVE_ROUTINE', 'SAVE_SCHEDULE'])
    expect(ops[0]).toMatchObject({ clientId: id, base: null })
    expect(ops[1]).toMatchObject({ body: { MONDAY: id, FRIDAY: null }, base: { MONDAY: 'r1' } })
  })
  it('keeps the guidance and the title until the name changes', async () => {
    await store.handle('/routines/r1', 'PUT', { name: 'UPPER_A', exercises: [], archived: false })
    expect(await ops()).toEqual([])
    const saved = await store.handle('/routines/r1', 'PUT', { ...push, name: 'Heavy' })
    expect(saved).toMatchObject({ title: 'Heavy', guardrails: ['Keep 1-3 reps in reserve.'] })
  })
  it('turns the days of a deleted routine into rest and frees its name', async () => {
    await store.handle('/routines/r1', 'PUT', { name: 'UPPER_A', exercises: [], archived: true })
    expect((await get<Schedule>('/schedule')).MONDAY).toBeNull()
    expect(await get<TrainingPlan>(monday)).toMatchObject({ type: 'rest' })
    await store.handle(`/routines/${id}`, 'PUT', { ...push, name: 'upper a' })
  })
  it('refuses taken and reserved names', async () => {
    for (const name of ['lower a', 'Rest', ' '])
      await expect(store.handle(`/routines/${id}`, 'PUT', { ...push, name })).rejects.toMatchObject({ status: 400 })
  })
  it('shows a day the server kept, and brings back a deleted routine with Use mine', async () => {
    await store.handle('/schedule', 'PUT', { MONDAY: 'r2' })
    await store.acknowledge(reply({ results: [answer(await take(), 'SUPERSEDED', ['MONDAY'])] }))
    const [lost] = await store.attention()
    expect(lost).toMatchObject({ fields: ['MONDAY'], current: { MONDAY: 'r1' } })
    await store.resolve(lost!, true)
    expect((await get<Schedule>('/schedule')).MONDAY).toBe('r2')
    await store.acknowledge(reply({ results: [answer(await take())] }))

    await store.handle('/routines/r1', 'PUT', { ...push, name: 'Heavy' })
    const routines = [routine('r1', 'UPPER_A', { archived: true })]
    await store.acknowledge(reply({ results: [answer(await take(), 'REJECTED')], routines }))
    await store.resolve((await store.attention())[0]!, true)
    expect(await get<Routine[]>('/routines')).toMatchObject([{ name: 'Heavy', archived: false }])
  })
})

describe('moved workouts on the phone', () => {
  // Monday is a gym day, the rest of the week is free.
  const monday = '2026-01-05'
  const wednesday = '2026-01-07'
  const friday = '2026-01-09'
  const move = { fromDate: monday, toDate: wednesday, workoutType: 'UPPER_A' }
  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const
  const schedule = days.map((dayOfWeek, index) => ({
    dayOfWeek,
    startsOn: '1970-01-01',
    routineId: index ? null : 'r1',
  }))
  const from = (over: Partial<Reply> = {}) => reply({ schedule, ...over })
  const week = async () => (await get<DashboardDay[]>(`/days?from=${monday}&to=2026-01-11`)).map((item) => item.status)
  const put = (to: string) => store.handle(`/workout-moves/${monday}`, 'PUT', { to })
  const undo = () => store.handle(`/workout-moves/${monday}`, 'DELETE')
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(`2026-01-06T12:00:00`), toFake: ['Date'] })
    await store.acknowledge(from())
    return () => vi.useRealTimers()
  })

  it('moves and undoes offline as one change, and keeps the logged workouts', async () => {
    expect(await get(`/days?from=${monday}&to=${monday}`)).toMatchObject([{ status: 'MISSED', canMoveTo: wednesday }])
    await expect(put(friday)).rejects.toMatchObject({ status: 400 })
    expect(await put(wednesday)).toEqual(move)
    expect(await week()).toEqual(['MOVED', 'REST', 'PLANNED', 'REST', 'REST', 'REST', 'REST'])
    expect(await get(`/training-plans/${wednesday}`)).toMatchObject({ workoutType: 'UPPER_A' })
    expect(await get(`/analytics/weekly?date=${monday}`)).toMatchObject({
      training: { scheduledWorkouts: 1, completedWorkouts: 0, missedWorkouts: 0 },
    })
    expect(await ops()).toMatchObject([{ type: 'SAVE_MOVE', date: monday, body: { to: wednesday }, base: null }])
    await undo()
    expect((await week())[0]).toBe('MISSED')
    expect(await get('/workouts')).toEqual([])
  })

  it('survives a reload and an older server, and sends an undo with what it knew', async () => {
    await put(wednesday)
    const op = await take()
    await store.acknowledge(from({ results: [answer(op)], workoutMoves: [move] }))
    expect((await week())[0]).toBe('MOVED')
    await undo()
    expect(await take()).toMatchObject({ type: 'SAVE_MOVE', date: monday, body: { to: null }, base: { to: wednesday } })
    expect((await week())[0]).toBe('MISSED')
  })

  it('refuses to undo once the moved workout is done', async () => {
    await store.acknowledge(from({ workoutMoves: [move] }))
    await store.handle('/workouts', 'POST', { ...session, date: wednesday, status: 'COMPLETED' })
    await expect(undo()).rejects.toMatchObject({ status: 400 })
    expect(await week()).toMatchObject(['MOVED', 'REST', 'DONE', 'REST', 'REST', 'REST', 'REST'])
    expect((await ops()).map((op) => op.type)).toEqual(['SAVE_WORKOUT'])
  })

  it('restores the day when the server refuses, and the other changes still count', async () => {
    await put(wednesday)
    await saveLog({ steps: 5000 })
    const { ops: sent } = await store.takeWaiting(100)
    await store.acknowledge(
      from({ results: [answer(sent[0]!, 'REJECTED'), answer(sent[1]!)], dailyLogs: [serverLog({ steps: 5000 })] }),
    )
    expect((await week()).slice(0, 3)).toEqual(['MISSED', 'REST', 'REST'])
    expect(await ops()).toEqual([])
    expect((await get<DailyLog>(`/daily-logs/${day}`)).steps).toBe(5000)
    expect(await store.attention()).toMatchObject([{ op: { type: 'SAVE_MOVE' }, status: 'REJECTED' }])
  })

  it('keeps why a day was missed, changes it in place, and hides it once the workout is done', async () => {
    const why = (reason: string | null) => store.handle(`/missed-reasons/${monday}`, 'PUT', { reason })
    const shown = async () => (await get<DashboardDay[]>(`/days?from=${monday}&to=${monday}`))[0]!.missedReason
    await expect(store.handle(`/missed-reasons/${friday}`, 'PUT', { reason: 'OTHER' })).rejects.toMatchObject({
      status: 400,
    })
    await why('NO_TIME')
    await why('SLEPT_LATE')
    expect(await shown()).toBe('SLEPT_LATE')
    expect(await get('/workouts')).toEqual([])
    const op = await take()
    expect(op).toMatchObject({ type: 'SAVE_MISSED_REASON', date: monday, body: { reason: 'SLEPT_LATE' }, base: null })
    await store.acknowledge(from({ results: [answer(op)], missedReasons: [{ date: monday, reason: 'SLEPT_LATE' }] }))
    expect(await shown()).toBe('SLEPT_LATE')

    await why(null)
    expect(await shown()).toBeNull()
    expect(await ops()).toMatchObject([{ body: { reason: null }, base: { reason: 'SLEPT_LATE' } }])
    await why('OTHER')
    await store.handle('/workouts', 'POST', { ...session, date: monday, status: 'COMPLETED' })
    expect(await shown()).toBeNull()
  })

  it('keeps an activity offline, edits it in place, and deletes it', async () => {
    const id = crypto.randomUUID()
    const activity = { date: wednesday, name: 'Badminton', minutes: null, note: null }
    const shown = async () => (await get<DashboardDay[]>(`/days?from=${wednesday}&to=${wednesday}`))[0]!.activities
    await store.handle(`/activities/${id}`, 'PUT', activity)
    await store.handle(`/activities/${id}`, 'PUT', { ...activity, minutes: 90 })
    expect(await shown()).toMatchObject([{ id, name: 'Badminton', minutes: 90 }])
    const op = await take()
    expect(op).toMatchObject({ type: 'SAVE_ACTIVITY', clientId: id, body: { minutes: 90, deleted: false }, base: null })
    await store.acknowledge(from({ results: [answer(op)], activities: [{ id, ...activity, minutes: 90 }] }))

    await store.handle(`/activities/${id}`, 'DELETE')
    expect(await shown()).toEqual([])
    expect(await ops()).toMatchObject([{ body: { minutes: 90, deleted: true }, base: { minutes: 90, deleted: false } }])
    expect(await get('/workouts')).toEqual([])
  })

  it('sends a move after the change of the week it needs, and one from before it first', async () => {
    await put(wednesday)
    await store.handle('/schedule', 'PUT', { FRIDAY: 'r2' })
    expect((await store.takeWaiting(100)).ops.map((op) => op.type)).toEqual(['SAVE_MOVE', 'SAVE_SCHEDULE'])
  })
})

describe('records on the phone', () => {
  it('answers the screens offline and queues every change', async () => {
    await store.acknowledge(reply())
    const created = (await store.handle('/workouts', 'POST', session)) as Workout
    await saveLog({ steps: 5000 })
    await store.handle('/body-metrics', 'POST', { date: day, weightKg: 84.5, waistCm: null, bodyFatPercentage: null })
    expect(await get<Workout>(`/workouts/${created.id}`)).toMatchObject({ workoutType: 'UPPER_A' })
    expect((await get<DailyLog>(`/daily-logs/${day}`)).steps).toBe(5000)
    expect(await get<Measurement[]>('/body-metrics')).toHaveLength(1)
    expect(await get(`/days?from=${day}&to=${day}`)).toMatchObject([{ date: day, steps: 5000, weightKg: 84.5 }])
    expect((await get<Dashboard>('/dashboard')).today.date).toBe(localDate())
    expect((await ops()).map((op) => op.type)).toEqual(['SAVE_WORKOUT', 'SAVE_DAILY_LOG', 'SAVE_BODY_METRIC'])
    expect((await ops())[0]).toMatchObject({ clientId: created.id, base: null })
  })

  it('saves a finished workout once, even when it is sent twice', async () => {
    const finished = { ...session, status: 'COMPLETED', clientId: '11111111-1111-4111-8111-111111111111' }
    await store.handle('/workouts', 'POST', finished)
    await store.handle('/workouts', 'POST', finished)
    expect(await store.handle('/workouts', 'GET')).toHaveLength(1)
    expect(await ops()).toHaveLength(1)
  })

  it('refuses what the backend refuses', async () => {
    await store.acknowledge(reply({ workouts: [serverWorkout({ status: 'COMPLETED' })] }))
    await expect(store.handle('/workouts/7', 'PUT', session)).rejects.toMatchObject({ status: 409 })
    await expect(store.handle('/workouts/8', 'PUT', session)).rejects.toMatchObject({ status: 404 })
    const metric = { date: day, weightKg: 84, waistCm: null, bodyFatPercentage: null }
    await store.handle('/body-metrics', 'POST', metric)
    await expect(store.handle('/body-metrics', 'POST', metric)).rejects.toMatchObject({ status: 409 })
    expect(await ops()).toHaveLength(1)
  })

  it('corrects a finished workout and keeps it finished', async () => {
    const finished = serverWorkout({ status: 'COMPLETED', notes: 'Old', durationMinutes: 60 })
    await store.acknowledge(reply({ workouts: [finished] }))
    // The notes were changed elsewhere after the form opened.
    await store.acknowledge(reply({ workouts: [{ ...finished, notes: 'Changed elsewhere' }] }))
    const values = { ...finished, status: 'PLANNED', exercises: [bench(9)] }
    const saved = await store.handle('/workouts/7/correction', 'PUT', values, finished)
    expect(saved).toMatchObject({ status: 'COMPLETED', notes: 'Changed elsewhere', durationMinutes: 60 })
    expect((saved as Workout).exercises[0]!.sets[0]!.reps).toBe(9)
    const [op] = await ops()
    expect(op).toMatchObject({ workoutId: 7, body: { status: 'COMPLETED' }, base: { exercises: [bench(8)] } })
    await expect(store.handle('/workouts/8/correction', 'PUT', values, finished)).rejects.toMatchObject({ status: 404 })
  })

  it('corrects a saved measurement, sent or not', async () => {
    const metric = { id: 4, date: day, weightKg: 84, waistCm: 90, bodyFatPercentage: null, createdAt: '' }
    await store.acknowledge(reply({ bodyMetrics: [metric] }))
    const corrected = { ...metric, weightKg: 83, waistCm: null }
    expect(await store.handle('/body-metrics/4', 'PUT', corrected, metric)).toMatchObject({ id: 4, weightKg: 83 })
    expect(await ops()).toMatchObject([
      { type: 'SAVE_BODY_METRIC', body: { date: day, weightKg: 83, waistCm: null }, base: { weightKg: 84 } },
    ])

    const unsent = { date: '2026-01-06', weightKg: 85, waistCm: null, bodyFatPercentage: null }
    await store.handle('/body-metrics', 'POST', unsent)
    await store.handle('/body-metrics/2026-01-06', 'PUT', { ...unsent, weightKg: 82 }, unsent)
    expect(await ops()).toHaveLength(2)
    expect((await ops())[1]).toMatchObject({ body: { weightKg: 82 }, base: null })
    const missing = { ...unsent, date: '2026-01-07' }
    await expect(store.handle('/body-metrics/9', 'PUT', missing, missing)).rejects.toMatchObject({ status: 404 })
  })

  it('makes several edits of one unsent record a single change', async () => {
    await saveLog({ steps: 5000 })
    await saveLog({ steps: 6000, sleepMinutes: 400 })
    const [op, ...rest] = await ops()
    expect(rest).toEqual([])
    expect(op).toMatchObject({ base: null, body: { steps: 6000, sleepMinutes: 400 } })
  })

  it('queues nothing when a save changes nothing', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 5000 })] }))
    await saveLog({ steps: 5000 })
    expect(await ops()).toEqual([])
  })

  it('does not undo a sync that arrived while a form was open', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 5000 })] }))
    const opened = await get<DailyLog>(`/daily-logs/${day}`)
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 5000, estimatedCalories: 2100 })] }))
    const saved = await saveLog({ steps: 5000, sleepMinutes: 400 }, opened)
    expect(saved).toMatchObject({ steps: 5000, estimatedCalories: 2100, sleepMinutes: 400 })
  })

  it('stops calling a number imported once it is typed over', async () => {
    const imported = serverLog({ steps: 5000, sleepMinutes: 400, importedFields: ['sleepMinutes', 'steps'] })
    await store.acknowledge(reply({ dailyLogs: [imported] }))
    expect(await saveLog({ steps: 6500, sleepMinutes: 400 }, { ...imported })).toMatchObject({
      steps: 6500,
      importedFields: ['sleepMinutes'],
    })
  })

  it('treats a form opened before the day had a log as blank', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog({ estimatedCalories: 2100 })] }))
    expect(await saveLog({ sleepMinutes: 400 }, null)).toMatchObject({ estimatedCalories: 2100, sleepMinutes: 400 })
  })
})

describe('health readings', () => {
  const log = () => get<DailyLog>(`/daily-logs/${day}`)
  beforeEach(() => store.setHealth([{ date: day, steps: 5000, sleepMinutes: 430 }]))

  it('show before the server has them, without becoming a change', async () => {
    expect(await log()).toMatchObject({ steps: 5000, sleepMinutes: 430, importedFields: ['sleepMinutes', 'steps'] })
    expect(await ops()).toEqual([])
  })
  it('survive a server reply that does not have them yet', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog({ estimatedCalories: 2100 })] }))
    expect(await log()).toMatchObject({ steps: 5000, estimatedCalories: 2100 })
  })
  it('never replace what was typed, here or on the server', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 9000 })] }))
    expect((await log()).steps).toBe(9000)
    await saveLog({ steps: 9000, sleepMinutes: 400 }, await log())
    expect(await log()).toMatchObject({ steps: 9000, sleepMinutes: 400, importedFields: [] })
  })
  it('are left out of a change to another field', async () => {
    await saveLog({ ...(await log()), energy: 'HIGH' }, await log())
    expect(await ops()).toMatchObject([{ base: null, body: { energy: 'HIGH', steps: null, sleepMinutes: null } }])
    expect(await log()).toMatchObject({ energy: 'HIGH', steps: 5000 })
  })
  it('answer when the nights were, and stay out of a change to another field', async () => {
    const night = { sleepStart: '2026-01-04T23:30:00', wakeTime: `${day}T06:00:00` }
    await store.setHealth([{ date: day, ...night }])
    expect(await log()).toMatchObject({ ...night, importedFields: ['sleepStart', 'wakeTime'] })
    expect(await get(`/analytics/sleep-timing?from=${day}&to=${day}`)).toMatchObject({
      nights: [{ date: day, ...night }],
      averageWakeTime: '06:00:00',
      nightsMissingTimes: 0,
    })
    await saveLog({ ...(await log()), energy: 'HIGH' }, await log())
    expect(await ops()).toMatchObject([{ body: { energy: 'HIGH', sleepStart: null, wakeTime: null } }])
  })
  it('queue nothing when their form is saved as it was', async () => {
    await saveLog(await log(), await log())
    expect(await ops()).toEqual([])
  })
  it('count toward this week’s averages at once', async () => {
    await store.acknowledge(reply())
    await store.setHealth([{ date: localDate(), steps: 5000 }])
    expect(await get('/analytics/weekly')).toMatchObject({ recovery: { averageSteps: 5000, averageSleepHours: null } })
    expect(await get(`/analytics/weekly?date=${shiftDate(localDate(), -7)}`)).toMatchObject({
      recovery: { averageSteps: null, stepsDaysLogged: 0 },
    })
  })
})

describe('sync', () => {
  it('shows habits and targets as last synced, and none from an older server', async () => {
    const targets = [{ startsOn: day, sleep: {}, dailySteps: 8000 }]
    await store.acknowledge(reply({ habits: { date: day, habits: [] }, habitTargets: targets }))
    expect(await get('/habits')).toEqual({ date: day, habits: [] })
    expect(await get('/habits/targets')).toEqual(targets)
    await store.acknowledge(reply())
    await expect(get('/habits')).rejects.toMatchObject({ status: 404 })
    expect(await get('/habits/targets')).toEqual([])
  })

  it('keeps the phone ID of a workout after the server gives it a number', async () => {
    const created = (await store.handle('/workouts', 'POST', session)) as Workout
    const op = await take()
    await store.acknowledge(
      reply({ results: [answer(op)], workouts: [serverWorkout()], workoutClientIds: { 7: String(created.id) } }),
    )
    expect(await ops()).toEqual([])
    expect(await get<Workout[]>('/workouts')).toMatchObject([{ id: created.id }])
    await store.handle(`/workouts/${created.id}/status`, 'PATCH', { status: 'COMPLETED' })
    expect((await ops())[0]).toMatchObject({ clientId: created.id, base: { status: 'PLANNED' } })
  })

  it('queues an edit made while the first is in flight, compared with what was sent', async () => {
    await saveLog({ steps: 5000 })
    const first = await take()
    await saveLog({ steps: null, sleepMinutes: 400 })
    // Not sent until the first is answered.
    expect((await take()).id).toBe(first.id)
    expect(await store.acknowledge(reply({ results: [answer(first)], dailyLogs: [serverLog({ steps: 5000 })] }))).toBe(
      true,
    )
    expect(await get<DailyLog>(`/daily-logs/${day}`)).toMatchObject({ steps: null, sleepMinutes: 400 })
    expect(await take()).toMatchObject({ base: { steps: 5000 }, body: { steps: null, sleepMinutes: 400 } })
  })

  it('shows a server change next to an unsent one', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 1 })] }))
    await saveLog({ steps: 1, sleepMinutes: 400 })
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 1, estimatedCalories: 2100 })] }))
    expect(await get<DailyLog>(`/daily-logs/${day}`)).toMatchObject({ estimatedCalories: 2100, sleepMinutes: 400 })
  })

  it('ignores records older than the last reply, but settles its changes', async () => {
    const old = reply({ dailyLogs: [serverLog({ steps: 1 })] })
    await saveLog({ steps: 2 })
    const op = await take()
    await store.acknowledge(reply({ dailyLogs: [serverLog({ steps: 2 })] }))
    await store.acknowledge({ ...old, results: [answer(op)] })
    expect(await ops()).toEqual([])
    expect((await get<DailyLog>(`/daily-logs/${day}`)).steps).toBe(2)
  })

  it('keeps a losing version until "Use mine" saves it again', async () => {
    await store.acknowledge(reply({ workouts: [serverWorkout()] }))
    await store.handle('/workouts/7', 'PUT', { ...session, notes: 'mine', exercises: [bench(10)] })
    const op = await take()
    const kept = serverWorkout({ notes: 'mine', exercises: [bench(12)] as Workout['exercises'] })
    await store.acknowledge(reply({ results: [answer(op, 'SUPERSEDED', ['exercises'])], workouts: [kept] }))
    const [item] = await store.attention()
    expect(item).toMatchObject({ status: 'SUPERSEDED', fields: ['exercises'], current: { exercises: [bench(12)] } })
    await store.resolve(item!, true)
    expect(await store.attention()).toEqual([])
    expect((await ops())[0]).toMatchObject({
      workoutId: 7,
      base: { exercises: [bench(12)] },
      body: { exercises: [bench(10)] },
    })
  })

  it('discards a losing version without changing anything', async () => {
    await saveLog({ steps: 1 })
    await store.acknowledge(
      reply({ results: [answer(await take(), 'SUPERSEDED', ['steps'])], dailyLogs: [serverLog({ steps: 9 })] }),
    )
    await store.resolve((await store.attention())[0]!, false)
    expect(await store.attention()).toEqual([])
    expect(await ops()).toEqual([])
  })

  it('lists a refused change, and can send it again', async () => {
    const created = (await store.handle('/workouts', 'POST', session)) as Workout
    await store.acknowledge(reply({ results: [answer(await take(), 'REJECTED')] }))
    expect(await get<Workout[]>('/workouts')).toEqual([])
    const [item] = await store.attention()
    expect(item).toMatchObject({
      status: 'REJECTED',
      message: 'steps must be greater than or equal to 0',
      current: null,
    })
    await store.resolve(item!, true)
    expect((await ops())[0]).toMatchObject({ clientId: created.id, base: null, body: { exercises: [bench(8)] } })
  })

  it('folds a refused change into the later edit of the same record', async () => {
    await store.acknowledge(reply({ dailyLogs: [serverLog()] }))
    await saveLog({ steps: -1, sleepMinutes: 400 })
    const first = await take()
    await saveLog({ steps: 10, sleepMinutes: 400 })
    await store.acknowledge(reply({ results: [answer(first, 'REJECTED')], dailyLogs: [serverLog()] }))
    expect(await store.attention()).toEqual([])
    expect(await take()).toMatchObject({ base: { sleepMinutes: null }, body: { steps: 10, sleepMinutes: 400 } })
  })
})

describe('deleting', () => {
  const other = '33333333-3333-4333-8333-333333333333'
  const weighIn = { id: 4, date: day, weightKg: 84, waistCm: 90, bodyFatPercentage: null, createdAt: `${day}T08:00:00` }
  const remove = (path: string, seen: unknown) => store.handle(path, 'DELETE', seen)
  const workouts = () => get<Workout[]>('/workouts')
  const weights = () => get<Measurement[]>('/body-metrics')

  it('hides the record at once, and sends the version that was seen until the server confirms', async () => {
    await store.acknowledge(reply({ workouts: [serverWorkout()], bodyMetrics: [weighIn] }))
    await remove('/workouts/7', (await workouts())[0])
    await remove('/body-metrics/4', weighIn)
    expect(await workouts()).toEqual([])
    expect(await weights()).toEqual([])
    expect(await ops()).toMatchObject([
      { type: 'DELETE_WORKOUT', workoutId: 7, body: {}, base: { status: 'PLANNED', exercises: [bench(8)] } },
      { type: 'DELETE_BODY_METRIC', date: day, body: {}, base: { weightKg: 84, waistCm: 90 } },
    ])
    // A reply from before it arrived does not bring the records back.
    await store.acknowledge(reply({ workouts: [serverWorkout()], bodyMetrics: [weighIn] }))
    expect(await workouts()).toEqual([])
    const { ops: sent } = await store.takeWaiting(100)
    await store.acknowledge(reply({ results: sent.map((op) => answer(op)), deletedWorkouts: ['7'] }))
    expect(await ops()).toEqual([])
    expect(await workouts()).toEqual([])
    // Again does no harm.
    await remove('/workouts/7', serverWorkout())
    expect(await ops()).toEqual([])
  })

  it('sends nothing for a record the server never had, and drops unsent edits of one it has', async () => {
    const created = (await store.handle('/workouts', 'POST', session)) as Workout
    await remove(`/workouts/${created.id}`, created)
    expect(await ops()).toEqual([])
    expect(await store.photosToRemove([String(created.id), other, day])).toEqual([String(created.id)])

    await store.acknowledge(reply({ workouts: [serverWorkout()] }))
    await store.handle('/workouts/7', 'PUT', { ...session, notes: 'mine' })
    await remove('/workouts/7', (await workouts())[0])
    expect(await ops()).toMatchObject([{ type: 'DELETE_WORKOUT', base: { notes: null } }])
  })

  it('waits for a change of the same record that is already on its way', async () => {
    const created = (await store.handle('/workouts', 'POST', session)) as Workout
    const first = await take()
    await remove(`/workouts/${created.id}`, created)
    expect(await workouts()).toEqual([])
    expect(await take()).toEqual(first)
    await store.notSent([first.id])
    expect((await ops()).map((op) => op.type)).toEqual(['SAVE_WORKOUT', 'DELETE_WORKOUT'])
    await store.acknowledge(
      reply({ results: [answer(first)], workouts: [serverWorkout()], workoutClientIds: { 7: String(created.id) } }),
    )
    expect(await workouts()).toEqual([])
    expect(await take()).toMatchObject({ type: 'DELETE_WORKOUT', clientId: created.id, base: { notes: null } })
  })

  it('refuses when the record changed after it was opened', async () => {
    await store.acknowledge(reply({ bodyMetrics: [weighIn] }))
    await expect(remove('/body-metrics/4', { ...weighIn, weightKg: 80 })).rejects.toMatchObject({ status: 409 })
    expect(await weights()).toHaveLength(1)
  })

  it('takes a new weigh-in for the same day as a new record', async () => {
    await store.acknowledge(reply({ bodyMetrics: [weighIn] }))
    await remove('/body-metrics/4', weighIn)
    await store.handle('/body-metrics', 'POST', { date: day, weightKg: 82 })
    expect(await weights()).toMatchObject([{ weightKg: 82, waistCm: null }])
    const first = await take()
    expect(first.type).toBe('DELETE_BODY_METRIC')
    await store.acknowledge(reply({ results: [answer(first)] }))
    expect(await take()).toMatchObject({ type: 'SAVE_BODY_METRIC', base: null, body: { weightKg: 82 } })
  })

  describe('on the server, with an unsent edit here', () => {
    beforeEach(async () => {
      await store.acknowledge(reply({ workouts: [serverWorkout()], bodyMetrics: [weighIn] }))
      await store.handle('/workouts/7', 'PUT', { ...session, notes: 'mine' })
      await store.handle('/body-metrics/4', 'PUT', { ...weighIn, weightKg: 83 }, weighIn)
      const { ops: sent } = await store.takeWaiting(100)
      const later = new Date(Date.now() + 60_000).toISOString()
      await store.acknowledge(
        reply({ generatedAt: later, results: sent.map((op) => answer(op, 'DELETED')), deletedWorkouts: ['7'] }),
      )
    })

    it('stays deleted, and keeps the edit and the photo until you decide', async () => {
      expect(await workouts()).toEqual([])
      expect(await weights()).toEqual([])
      const waiting = await store.attention()
      expect(waiting).toMatchObject([
        { status: 'DELETED', fields: ['notes'], current: null },
        { status: 'DELETED', fields: ['weightKg'], current: null },
      ])
      expect(await store.photosToRemove(['7'])).toEqual([])
      for (const item of waiting) await store.resolve(item, false)
      expect(await store.attention()).toEqual([])
      expect(await ops()).toEqual([])
      expect(await store.photosToRemove(['7'])).toEqual(['7'])
    })

    it('is restored whole, as a new record with its photo', async () => {
      store.copyPhoto = vi.fn(() => Promise.resolve())
      for (const item of await store.attention()) await store.resolve(item, true)
      const [workout, metric] = await ops()
      expect(workout).toMatchObject({ base: null, body: { notes: 'mine', exercises: [bench(8)] } })
      expect(workout!.workoutId).toBeUndefined()
      expect(store.copyPhoto).toHaveBeenCalledWith('7', workout!.clientId)
      expect(await store.photosToRemove(['7', workout!.clientId!])).toEqual(['7'])
      expect(metric).toMatchObject({ base: null, body: { date: day, weightKg: 83, waistCm: 90 } })
      // Later than the deletion, also when this phone's clock is behind.
      expect(Date.parse(metric!.occurredAt)).toBeGreaterThan(Date.now() + 50_000)
    })
  })

  describe('here, after an edit on the server', () => {
    const edited = serverWorkout({ notes: 'from the website' })
    beforeEach(async () => {
      await store.acknowledge(reply({ workouts: [serverWorkout()] }))
      await remove('/workouts/7', serverWorkout())
      await store.acknowledge(reply({ results: [answer(await take(), 'SUPERSEDED', ['notes'])], workouts: [edited] }))
    })

    it('waits, and keeps the record when you choose that', async () => {
      const [item] = await store.attention()
      expect(await workouts()).toMatchObject([{ notes: 'from the website' }])
      expect(item).toMatchObject({
        op: { type: 'DELETE_WORKOUT' },
        fields: ['notes'],
        current: { notes: 'from the website' },
      })
      await store.resolve(item!, false)
      expect(await store.attention()).toEqual([])
      expect(await ops()).toEqual([])
      expect(await workouts()).toHaveLength(1)
    })

    it('deletes the version you saw when you choose that', async () => {
      await store.resolve((await store.attention())[0]!, true)
      expect(await workouts()).toEqual([])
      expect(await store.attention()).toEqual([])
      expect(await ops()).toMatchObject([{ type: 'DELETE_WORKOUT', base: { notes: 'from the website' } }])
    })

    it('asks again when it changed once more', async () => {
      const [item] = await store.attention()
      await store.acknowledge(reply({ workouts: [serverWorkout({ notes: 'and again' })] }))
      await expect(store.resolve(item!, true)).rejects.toMatchObject({ status: 409 })
      expect(await store.attention()).toMatchObject([{ current: { notes: 'and again' } }])
    })

    it('has nothing left to decide once it is deleted there too', async () => {
      await store.acknowledge(reply({ deletedWorkouts: ['7'] }))
      expect(await store.attention()).toEqual([])
    })
  })
})

describe('syncOnce', () => {
  const respond = (make: (sent: Op[]) => Reply) =>
    vi.fn(async (_: unknown, body: string) => ({
      status: 200,
      body: JSON.stringify(make((JSON.parse(body) as { ops: Op[] }).ops)),
    }))

  it('does nothing before pairing', async () => {
    const send = respond(() => reply())
    expect(await syncOnce(store, send)).toBeNull()
    expect(send).not.toHaveBeenCalled()
  })

  it('sends the same change again after a lost reply', async () => {
    await store.setMeta(server)
    await saveLog({ steps: 5000 })
    const [op] = await ops()
    await expect(syncOnce(store, () => Promise.reject(new Error('timeout')))).rejects.toThrow('timeout')
    const send = respond((sent) => reply({ results: sent.map((item) => answer(item)) }))
    expect(await syncOnce(store, send)).toBe(0)
    expect(JSON.parse(send.mock.calls[0]![1])).toEqual({ ops: [op] })
    expect(await ops()).toEqual([])
  })

  it('joins later edits to a change that never left the phone', async () => {
    await store.setMeta(server)
    await saveLog({ steps: 5000 })
    const offline = async () => {
      // Edited while the phone was still trying to connect.
      await saveLog({ steps: 6000 })
      throw Object.assign(new Error('offline'), { code: notSentCode })
    }
    await expect(syncOnce(store, offline)).rejects.toThrow('offline')
    await saveLog({ steps: 7000 })
    expect(await store.outbox()).toMatchObject([{ sent: false, op: { base: null, body: { steps: 7000 } } }])
  })

  it('keeps changes when the answer is not from this server', async () => {
    await store.setMeta(server)
    await saveLog({ steps: 5000 })
    await expect(syncOnce(store, async () => ({ status: 200, body: '<html>' }))).rejects.toThrow('unexpected answer')
    await expect(syncOnce(store, async () => ({ status: 401, body: '' }))).rejects.toThrow('Pair it again')
    await expect(
      syncOnce(
        store,
        respond(() => reply()),
      ),
    ).rejects.toThrow('did not answer every change')
    expect(await ops()).toHaveLength(1)
  })
})

describe('background worker', () => {
  it('does not change what the worker may already have sent', async () => {
    let handed: Op[] = []
    await saveLog({ steps: 5000 })
    await store.handOver(100, async (given) => void (handed = given))
    expect((await store.outbox())[0]!.sent).toBe(false)
    // Edited before the worker ran: still one change.
    await saveLog({ steps: 6000 })
    expect(await ops()).toMatchObject([{ id: handed[0]!.id, body: { steps: 6000 } }])
    // Edited after it ran: a second change, compared with the first.
    store.takeBack = async () => [handed[0]!.id]
    await saveLog({ steps: 7000 })
    expect(await ops()).toMatchObject([
      { id: handed[0]!.id, body: { steps: 6000 } },
      { base: { steps: 6000 }, body: { steps: 7000 } },
    ])
  })

  it('does not treat a change as unsent when the worker sent it meanwhile', async () => {
    await saveLog({ steps: 5000 })
    const { newlySent } = await store.takeWaiting(100)
    store.takeBack = async () => newlySent
    await store.notSent(newlySent)
    expect((await store.outbox())[0]!.sent).toBe(true)
  })

  it('applies a reply received while the app was closed', async () => {
    await saveLog({ steps: 1 })
    const op = await take()
    const saved = reply({ results: [answer(op, 'SUPERSEDED', ['steps'])], dailyLogs: [serverLog({ steps: 9 })] })
    expect(await applySavedReply(store, JSON.stringify(saved))).toBe(1)
    expect((await get<DailyLog>(`/daily-logs/${day}`)).steps).toBe(9)
    // Reading it again, as after a crash, changes nothing.
    expect(await applySavedReply(store, JSON.stringify(saved))).toBe(0)
    expect(await store.attention()).toHaveLength(1)
    expect(await applySavedReply(store, 'cut off')).toBe(0)
  })
})

describe('changes counted after a sync', () => {
  const days = ['2026-01-05', '2026-01-06', '2026-01-07']
  const save = (date: string, steps: number) => store.handle(`/daily-logs/${date}`, 'PUT', { ...blankLog, steps })
  const run = async (send: (body: string) => Promise<{ status: number; body: string }>, during = async () => {}) => {
    const before = await pending(store)
    await syncOnce(store, async (_, body) => {
      await during()
      return send(body)
    }).catch(() => {})
    return countChanges(before, await pending(store))
  }
  const unreachable = () => Promise.reject(Object.assign(new Error('offline'), { code: notSentCode }))
  const answers = (status: (op: Op) => 'APPLIED' | 'REJECTED') => (body: string) => {
    const { ops: sent } = JSON.parse(body) as { ops: Op[] }
    const results = sent.map((op) => answer(op, status(op)))
    return Promise.resolve({ status: 200, body: JSON.stringify(reply({ results })) })
  }
  beforeEach(async () => {
    await store.setMeta(server)
    for (const date of days) await save(date, 5000)
  })

  it('all fail without a connection', async () => {
    expect(await run(unreachable)).toEqual({ failed: 3, refused: 0, total: 3 })
  })
  it('counts an edit merged into an unsent one once', async () => {
    expect(await run(unreachable, async () => void (await save(days[0]!, 6000)))).toMatchObject({ failed: 3, total: 3 })
    expect(await ops()).toHaveLength(3)
  })
  it('includes a change made while the sync was failing', async () => {
    expect(await run(unreachable, async () => void (await save('2026-01-08', 1)))).toMatchObject({
      failed: 4,
      total: 4,
    })
  })
  it('some are refused, and only the first time', async () => {
    const send = answers((op) => (op.date === days[1] ? 'REJECTED' : 'APPLIED'))
    expect(await run(send)).toEqual({ failed: 0, refused: 1, total: 3 })
    expect(await run(send)).toEqual({ failed: 0, refused: 0, total: 0 })
  })
  it('all arrive', async () => {
    expect(await run(answers(() => 'APPLIED'))).toEqual({ failed: 0, refused: 0, total: 3 })
  })
  it('reads naturally', () => {
    expect([changesText(2, 15), changesText(1, 1)]).toEqual(['2 of 15 changes', '1 of 1 change'])
  })
})

describe('pairing code', () => {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  it('reads a code, even when wrapped over lines', () => {
    const code = encode(server)
    expect(readPairingCode(`${code.slice(0, 40)}\n ${code.slice(40)}`)).toEqual(server)
  })
  it.each([
    ['text', 'hello'],
    ['plain HTTP', encode({ ...server, url: 'http://server.test:4175' })],
    ['a short token', encode({ ...server, token: 'short' })],
    ['no certificate', encode({ ...server, certificate: undefined })],
  ])('refuses %s', (_, code) => {
    expect(() => readPairingCode(code)).toThrow('pairing code')
  })
})
