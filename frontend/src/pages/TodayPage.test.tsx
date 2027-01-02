import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tooltip } from 'radix-ui'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { api, ApiError } from '../api/client'
import type {
  Analysis,
  DailyLog,
  Dashboard,
  DashboardDay,
  Measurement,
  TrainingPlan,
  Workout,
  Settings,
} from '../api/contracts'
import { makeQueryClient } from '../api/queries'
import { settingsApi } from '../api/settings'
import type { WorkoutDraft } from '../features/workout-logger/draft'
import { shiftDate } from '../utils/format'
import { TodayPage } from './TodayPage'

// A Wednesday.
const today = '2026-01-07'
const log = {
  id: 1,
  date: today,
  sleepMinutes: 450,
  steps: 3000,
  energy: null,
  painNotes: null,
  recoveryNotes: 'Fine ',
  estimatedCalories: null,
  estimatedProteinGrams: null,
  importedFields: ['steps'],
} as unknown as DailyLog
const done = { ...log, energy: 'HIGH' } as DailyLog
const metric = {
  id: 4,
  date: today,
  weightKg: 84,
  waistCm: null,
  bodyFatPercentage: null,
  createdAt: '',
} as Measurement

const plain = {
  summary: 'Keep going.',
  interpretation: [],
  strengths: [],
  recommendations: [],
  generatedAt: '2026-01-06T10:00:00Z',
  freshness: { previousWeek: false, updatedSinceGenerated: false },
}

const day = (date: string, status: DashboardDay['status'], over: Partial<DashboardDay> = {}): DashboardDay => ({
  date,
  status,
  plannedWorkoutType: 'LOWER_A',
  workoutType: 'LOWER_A',
  session: null,
  sleepMinutes: null,
  steps: null,
  estimatedCalories: null,
  weightKg: null,
  movedTo: null,
  movedFrom: null,
  canMoveTo: null,
  missedReason: null,
  activities: [],
  ...over,
})
const rest = { plannedWorkoutType: 'REST', workoutType: 'REST' }
const upper = { plannedWorkoutType: 'UPPER_A', workoutType: 'UPPER_A' }
const session = (status: Workout['status'], over: Partial<Workout> = {}) =>
  ({ id: 8, date: today, workoutType: 'LOWER_A', status, notes: null, exercises: [], ...over }) as unknown as Workout

function setup({
  now = day(today, 'TODAY'),
  url = '/',
  logs = {},
  metrics = [],
  narrow = false,
  draft,
  workouts = [],
  monday = {},
  thursday = {},
  usual = { sleepMinutes: null, steps: null },
  analysis = null,
  next = [],
}: {
  now?: DashboardDay
  url?: string
  logs?: Record<string, DailyLog>
  metrics?: Measurement[]
  narrow?: boolean
  draft?: WorkoutDraft
  workouts?: Workout[]
  monday?: Partial<DashboardDay>
  thursday?: Partial<DashboardDay>
  usual?: { sleepMinutes: number | null; steps: number | null } | Error
  analysis?: Partial<Analysis> | null
  /** Days after this week. */
  next?: DashboardDay[]
} = {}) {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: narrow && media.includes('max-width'),
    addEventListener() {},
    removeEventListener() {},
  }))
  localStorage.clear()
  if (draft) localStorage.setItem('body-dashboard-workout', JSON.stringify(draft))
  const week = [
    day('2026-01-05', 'MISSED', { workoutType: 'UPPER_A', plannedWorkoutType: 'UPPER_A', ...monday }),
    day('2026-01-06', 'DONE', { session: session('COMPLETED', { id: 7, date: '2026-01-06' }) }),
    now,
    day('2026-01-08', 'PLANNED', { workoutType: 'UPPER_B', plannedWorkoutType: 'UPPER_B', ...thursday }),
    day('2026-01-09', 'REST', rest),
    day('2026-01-10', 'NO_PLAN', { workoutType: null, plannedWorkoutType: null }),
    day('2026-01-11', 'PLANNED'),
  ]
  vi.spyOn(api, 'latestAnalysis').mockResolvedValue(analysis && ({ ...plain, ...analysis } as Analysis))
  vi.spyOn(settingsApi, 'get').mockResolvedValue({ config: { provider: 'CLAUDE_CODE' } } as Settings)
  vi.spyOn(api, 'trends').mockImplementation((date) =>
    Promise.resolve({
      date,
      weight: { averageKg: 84.1, weekBeforeKg: 84, points: [] },
      nights: [],
      averageSleepMinutes: null,
      steps: { average: null, weekBefore: null, days: [] },
    }),
  )
  vi.spyOn(api, 'habitTargets').mockResolvedValue([
    { startsOn: '2026-01-01', sleep: { WEDNESDAY: { bedtime: '23:00:00', wakeTime: '06:30:00' } }, dailySteps: null },
  ])
  vi.spyOn(api, 'usual').mockImplementation(() =>
    usual instanceof Error ? Promise.reject(usual) : Promise.resolve({ from: '', to: '', ...usual }),
  )
  const spies = {
    dashboard: vi.spyOn(api, 'dashboard').mockResolvedValue({
      today: { date: today, dailyLog: null },
      week,
      body: { recentMetrics: metrics },
    } as unknown as Dashboard),
    days: vi
      .spyOn(api, 'days')
      .mockImplementation(({ from }) =>
        Promise.resolve(from >= today ? [...week, ...next].filter((item) => item.date >= from) : [day(from, 'MISSED')]),
      ),
    plan: vi.spyOn(api, 'plan').mockResolvedValue({
      date: today,
      workoutType: 'LOWER_A',
      warmup: [],
      guardrails: [],
      optional: [],
      exercises: [
        { name: 'Leg Press', sets: 3, reps: '8' },
        { name: 'Leg Curl', sets: 3 },
      ],
    } as unknown as TrainingPlan),
    dailyLog: vi.spyOn(api, 'dailyLog').mockImplementation((date) => Promise.resolve(logs[date] ?? null)),
    measurements: vi
      .spyOn(api, 'measurements')
      .mockImplementation((range) => Promise.resolve(metrics.filter((item) => item.date === range?.from))),
    workout: vi.spyOn(api, 'workout').mockImplementation((id) =>
      Promise.resolve(
        session('COMPLETED', {
          id: Number(id),
          durationMinutes: 58,
          sets: 2,
          volumeKg: 1234,
          newRecords: 1,
          exercises: [
            {
              exerciseName: 'Leg Press',
              sets: [
                { weightKg: 60, reps: 10 },
                { weightKg: 60, reps: 10 },
              ],
            },
          ] as unknown as Workout['exercises'],
        }),
      ),
    ),
    workouts: vi.spyOn(api, 'workouts').mockResolvedValue(workouts),
    saveLog: vi
      .spyOn(api, 'saveDailyLog')
      .mockImplementation((_, values) => Promise.resolve({ ...log, ...values, steps: 9000 } as DailyLog)),
    addWeight: vi.spyOn(api, 'createMeasurement').mockImplementation((input) => {
      metrics = [{ ...metric, ...input }]
      return Promise.resolve(metrics[0]!)
    }),
    fixWeight: vi
      .spyOn(api, 'correctMeasurement')
      .mockImplementation((input) => Promise.resolve({ ...metric, ...input })),
    addWorkout: vi
      .spyOn(api, 'createWorkout')
      .mockImplementation((input) => Promise.resolve(input as unknown as Workout)),
  }
  const router = createMemoryRouter(
    [
      { path: '/', element: <TodayPage /> },
      { path: '*', element: <p>Elsewhere</p> },
    ],
    { initialEntries: ['/before', url] },
  )
  const { unmount } = render(
    <QueryClientProvider client={makeQueryClient()}>
      <Tooltip.Provider>
        <RouterProvider router={router} />
        <Toaster />
      </Tooltip.Provider>
    </QueryClientProvider>,
  )
  return { ...spies, unmount, router, user: userEvent.setup() }
}
const at = (router: ReturnType<typeof setup>['router']) => router.state.location.pathname + router.state.location.search
const card = (name: string) => screen.findByRole('region', { name })
const link = (name: string | RegExp) => screen.findByRole('link', { name })
const dayButton = (name: string | RegExp) => screen.findByRole('button', { name })
const save = () => screen.getByRole('button', { name: 'Save check-in' })
const reload = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** The card of a saved check-in. */
async function saved() {
  await screen.findByRole('link', { name: 'Edit check-in' })
  return within(screen.getByRole('region', { name: 'Check-in' }))
}

describe('the main card', () => {
  it.each([true, false])('starts today’s workout, or changes it first (phone: %s)', async (narrow) => {
    setup({ narrow, now: day(today, 'TODAY', { session: session('PLANNED') }) })
    expect(await screen.findByRole('heading', { name: /Lower A today\.\s+2 exercises planned\./ })).toBeVisible()
    expect(await link('Start workout')).toHaveAttribute('href', `/workout/${today}?type=LOWER_A&start`)
    expect(await link('Change workout')).toHaveAttribute('href', `/workout/${today}?type=LOWER_A`)
    const planned = within(screen.getByRole('list', { name: 'Planned exercises' })).getAllByRole('listitem')
    expect(planned.map((item) => item.textContent)).toEqual(['Leg Press3 sets', 'Leg Curl3 sets'])
    // On a phone the button comes before the exercises, also for a screen reader.
    const before = screen.getByRole('link', { name: 'Start workout' }).compareDocumentPosition(planned[0]!)
    expect(Boolean(before & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(narrow)
  })

  it.each([
    ['Rest today instead', { workoutType: 'REST', status: 'COMPLETED' }],
    ['Mark as missed', { workoutType: 'LOWER_A', status: 'MISSED' }],
  ])('%s', async (name, record) => {
    const { user, addWorkout } = setup()
    await user.click(await screen.findByRole('button', { name: 'More for this day' }))
    await user.click(await screen.findByRole('menuitem', { name }))
    await waitFor(() => expect(addWorkout).toHaveBeenCalledWith(expect.objectContaining({ date: today, ...record })))
  })

  it.each([true, false])('continues or finishes a workout in progress (phone: %s)', async (narrow) => {
    const exercises = [{ name: 'Leg Press', plan: { sets: 3 }, targets: [], sets: [{ weightKg: 1, reps: 1 }] }]
    const draft = { date: today, type: 'LOWER_A', exercises, current: 0, startedAt: new Date().toISOString() }
    setup({ narrow, draft: draft as unknown as WorkoutDraft })
    expect(await screen.findByRole('heading', { name: /1 of 3 sets/ })).toBeVisible()
    expect(screen.getByText('Next: Leg Press, set 2')).toBeVisible()
    expect(await link('Continue')).toHaveAttribute('href', `/workout/${today}`)
    expect(await link('Finish')).toHaveAttribute('href', `/workout/${today}?finish`)
  })

  it('asks about a workout left running for more than six hours, and discards only after asking', async () => {
    const startedAt = new Date(Date.now() - 7 * 3_600_000).toISOString()
    const draft = { date: today, type: 'LOWER_A', exercises: [], current: 0, startedAt } as unknown as WorkoutDraft
    const { user } = setup({ narrow: true, draft })
    expect(await screen.findByText(/Still going\?/)).toBeVisible()
    expect(screen.queryByRole('timer')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(localStorage.getItem('body-dashboard-workout')).toContain('LOWER_A')
    await user.click(await screen.findByRole('button', { name: 'Discard workout' }))
    await link('Start workout')
    expect(localStorage.getItem('body-dashboard-workout')).toBe('')
  })

  it('shows what a finished workout came to, and adds its time', async () => {
    const earlier = session('COMPLETED', { id: 2, date: '2026-01-02', sets: 3, volumeKg: 900, createdAt: '' })
    const { user } = setup({ now: day(today, 'DONE', { session: session('COMPLETED') }), workouts: [earlier] })
    expect(await screen.findByRole('heading', { name: /Lower A done\.\s+Your highest total so far\./ })).toBeVisible()
    expect(screen.getByText('1,234 kg across 2 sets, with 1 new record.')).toBeVisible()
    expect(screen.getByText('2 × 10 at 60 kg')).toBeVisible()
    expect(await link('See every set')).toHaveAttribute('href', '/training/workouts/8')
    expect(await link('Log another')).toHaveAttribute('href', `/workout/${today}`)
    expect(screen.getByText('It took 58 min.')).toBeVisible()

    const correct = vi.spyOn(api, 'correctWorkout').mockResolvedValue(session('COMPLETED', { durationMinutes: 61 }))
    await user.click(screen.getByRole('button', { name: 'Change time' }))
    const minutes = await screen.findByLabelText('Minutes')
    await user.clear(minutes)
    await user.type(minutes, '61')
    await user.click(screen.getByRole('button', { name: 'Save time' }))
    await waitFor(() =>
      expect(correct).toHaveBeenCalledWith(
        '8',
        expect.objectContaining({ durationMinutes: 61 }),
        expect.objectContaining({ durationMinutes: 58 }),
      ),
    )
  })

  it('does not call a total the highest when an earlier one was higher', async () => {
    const earlier = session('COMPLETED', { id: 2, date: '2026-01-02', sets: 3, volumeKg: 5000, createdAt: '' })
    const { workouts } = setup({ now: day(today, 'DONE', { session: session('COMPLETED') }), workouts: [earlier] })
    expect(await screen.findByText(/1,234 kg across/)).toBeVisible()
    await waitFor(() => expect(workouts).toHaveBeenCalled())
    expect(screen.queryByText(/highest total/)).toBeNull()
  })

  it('asks for sleep times on a rest day until they are there', async () => {
    setup({ now: day(today, 'REST', rest), logs: { [today]: done } })
    expect(await screen.findByRole('heading', { name: /Rest today\.\s+Upper B is tomorrow\./ })).toBeVisible()
    expect(await screen.findByText('You slept 7h 30m and your energy is high.')).toBeVisible()
    expect(await link('Add sleep times')).toHaveAttribute('href', '/?check-in=sleep')
    expect(await link('Do a workout anyway')).toHaveAttribute('href', `/workout/${today}`)
    expect(await link('Do Upper A today (missed Monday)')).toHaveAttribute(
      'href',
      `/workout/${today}?type=UPPER_A&start`,
    )
    expect(await screen.findByRole('heading', { name: 'Tomorrow’s workout' })).toBeVisible()
  })

  it('shows a planned walk as active recovery, not as a gym day', async () => {
    const walk = { plannedWorkoutType: 'ACTIVE_RECOVERY', workoutType: 'ACTIVE_RECOVERY' }
    setup({ now: day(today, 'REST', walk) })
    expect(await screen.findByText(/Active recovery today\./)).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Start workout' })).toBeNull()
  })

  it('leads with a workout on a rest day that has its sleep times', async () => {
    const times = { sleepStart: '2026-01-06T23:30:00', wakeTime: '2026-01-07T06:00:00' }
    setup({
      now: day(today, 'REST', rest),
      logs: { [today]: { ...done, ...times } },
      thursday: { status: 'REST', ...rest },
    })
    await waitFor(async () => expect(await link('Do a workout anyway')).toHaveClass('button-primary'))
    expect(screen.queryByRole('link', { name: 'Add sleep times' })).toBeNull()
    expect(await screen.findByRole('heading', { name: 'Sunday’s workout' })).toBeVisible()
  })

  it.each([
    ['today', '/', { now: day(today, 'REST', rest) }, 'Do a workout anyway'],
    ['a past day', '/?date=2026-01-05', { monday: { status: 'REST', ...rest } }, 'Log a workout'],
    ['a coming day', '/?date=2026-01-09', {}, null],
  ] as const)('shows a rest day on %s', async (_, url, over, action) => {
    setup({ url, ...over })
    expect(await screen.findByText('Rest day')).toBeVisible()
    expect(screen.getByText('Rest days never count against your week.')).toBeVisible()
    if (action) expect(await link(action)).toBeVisible()
    else expect(screen.queryByRole('link', { name: /workout|sleep times/ })).toBeNull()
  })

  it.each([
    ['its week', '/', ['Slept well.'], true],
    ['another week', '/?date=2025-12-31', ['Slept well.'], false],
    ['an empty list', '/', [], false],
  ])('shows what goes well only in the week of the analysis: %s', async (_, url, strengths, shown) => {
    const { days } = setup({ url, now: day(today, 'REST', rest), analysis: { strengths } })
    if (url !== '/') days.mockResolvedValue([day('2025-12-31', 'REST', rest)])
    await screen.findByText('Rest day')
    await screen.findByText('Keep going.')
    expect(Boolean(screen.queryByRole('heading', { name: /Going well/ }))).toBe(shown)
  })

  it('logs, makes up or explains a missed day', async () => {
    const { user, addWorkout } = setup({ url: '/?date=2026-01-05', next: [day('2026-01-12', 'PLANNED', upper)] })
    expect(await screen.findByRole('heading', { name: /Upper A missed\.\s+It’s back next Monday\./ })).toBeVisible()
    expect(screen.getByText('Upper A is planned for Monday, January 12.')).toBeVisible()
    expect(await link('Do it today')).toHaveAttribute('href', `/workout/${today}?type=UPPER_A&start`)
    expect(await link('I did this')).toHaveAttribute('href', '/workout/2026-01-05?type=UPPER_A')
    await user.click(screen.getByRole('button', { name: 'Add a note' }))
    await user.type(await screen.findByLabelText('Note'), 'Travelling')
    expect(reload()).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    await waitFor(() =>
      expect(addWorkout).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2026-01-05', workoutType: 'UPPER_A', status: 'MISSED', notes: 'Travelling' }),
      ),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(reload()).toBe(false)
  })

  it('saves what got in the way with one tap, changes it, and clears it with another tap', async () => {
    const { user, days } = setup({ url: '/?date=2025-12-29' })
    const save = vi.spyOn(api, 'saveMissedReason').mockImplementation((date, reason) => {
      days.mockResolvedValue([day('2025-12-29', 'MISSED', { missedReason: reason })])
      return Promise.resolve({ date, reason })
    })
    const group = within(await screen.findByRole('group', { name: 'What got in the way?' }))
    expect(screen.getByText('Optional. It helps your weekly plan spot patterns.')).toBeVisible()
    for (const [name, reason, pressed] of [
      ['Slept too late', 'SLEPT_LATE', 1],
      ['No time', 'NO_TIME', 1],
      ['No time', null, 0],
    ] as const) {
      await user.click(group.getByRole('button', { name }))
      await waitFor(() => expect(save).toHaveBeenLastCalledWith('2025-12-29', reason))
      await screen.findByText(reason ? 'Saved. Your weekly plan can use this.' : /^Optional/)
      expect(group.queryAllByRole('button', { pressed: true })).toHaveLength(pressed)
    }
  })

  it('brings the saved reason back when a change fails', async () => {
    const { user } = setup({ url: '/?date=2026-01-05', monday: { missedReason: 'LOW_ENERGY' } })
    vi.spyOn(api, 'saveMissedReason').mockRejectedValue(new ApiError(0, 'No connection.'))
    const group = within(await screen.findByRole('group', { name: 'What got in the way?' }))
    await waitFor(() =>
      expect(group.getByRole('button', { name: 'Low energy' })).toHaveAttribute('aria-pressed', 'true'),
    )
    await user.click(group.getByRole('button', { name: 'Sick or sore' }))
    expect(await screen.findByText('Not saved. No connection.')).toBeVisible()
    expect(group.getByRole('button', { name: 'Low energy' })).toHaveAttribute('aria-pressed', 'true')
    expect(group.getByRole('button', { name: 'Sick or sore' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('adds an activity to a rest day, which then shows it, and changes it', async () => {
    const { user, dashboard } = setup({ now: day(today, 'REST', rest) })
    const save = vi.spyOn(api, 'saveActivity').mockImplementation((id, body) => Promise.resolve({ id, ...body }))
    await user.click(await screen.findByRole('button', { name: 'More for this day' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Add an activity' }))
    await user.click(await screen.findByRole('button', { name: 'Save activity' }))
    expect(screen.getByText('Enter a name.')).toBeVisible()
    await user.type(screen.getByLabelText('Activity'), ' Badminton ')
    expect(reload()).toBe(true)
    const before = (await dashboard.mock.results[0]!.value) as Dashboard
    const activity = { id: 'a1', date: today, name: 'Badminton', minutes: 90, note: 'Doubles' }
    dashboard.mockResolvedValue({
      ...before,
      week: before.week.map((item) => (item.date === today ? { ...item, activities: [activity] } : item)),
    })
    await user.click(screen.getByRole('button', { name: 'Save activity' }))
    const [id, body] = save.mock.calls[0]!
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(body).toEqual({ date: today, name: 'Badminton', minutes: null, note: null })

    expect(await dayButton('Wednesday 7, today, Badminton, Rest')).toBeVisible()
    expect(screen.getByRole('heading', { name: /Rest day with Badminton\./ })).toBeVisible()
    expect(screen.getByText('Doubles')).toBeVisible()
    // It is not a workout.
    expect(screen.getByText('2 gym days').parentElement).toHaveTextContent('2 gym days left')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Edit Badminton' }))
    expect(await screen.findByLabelText('Minutes')).toHaveValue('90')
    const remove = vi.spyOn(api, 'deleteActivity').mockResolvedValue()
    await user.click(screen.getByRole('button', { name: 'Delete activity' }))
    expect(remove).not.toHaveBeenCalled()
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Delete this activity?' })).getByRole('button', {
        name: 'Delete activity',
      }),
    )
    await waitFor(() => expect(remove).toHaveBeenCalledWith('a1'))
  })

  it('keeps a missed day missed, with its activity beside it', async () => {
    const activity = { id: 'a1', date: '2026-01-05', name: 'Badminton', minutes: null, note: null }
    setup({ url: '/?date=2026-01-05', monday: { activities: [activity] } })
    expect(await dayButton('Monday 5, Missed, Badminton')).toBeVisible()
    expect(await screen.findByText('Missed gym day')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Edit Badminton' })).toBeVisible()
  })

  it('does not promise a missed workout that is not planned again', async () => {
    setup({ url: '/?date=2026-01-05' })
    expect(await screen.findByRole('heading', { name: /^Upper A missed\.\s*$/ })).toBeVisible()
    expect(screen.queryByText(/back|is planned for/)).toBeNull()
  })

  it('only shows the plan of a coming day', async () => {
    const { user } = setup({ url: '/?date=2026-01-08' })
    expect(await screen.findByRole('heading', { name: /Upper B tomorrow\./ })).toBeVisible()
    expect(await screen.findByText('Leg Press')).toBeVisible()
    expect(screen.queryByRole('link', { name: /start|log|check in/i })).toBeNull()
    expect(within(await card('Check-in')).getByText('You can check in tomorrow.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Open plan' }))
    expect(await screen.findByRole('dialog', { name: 'Lower A' })).toBeVisible()
  })

  it('starts something on a day without a plan', async () => {
    setup({ now: day(today, 'NO_PLAN', { workoutType: null, plannedWorkoutType: null }) })
    expect(await link('Start a workout')).toHaveAttribute('href', `/workout/${today}`)
    expect(await link('Plan my week')).toHaveAttribute('href', '/training')
  })

  it.each([
    [false, ['Workout', 'Check-in', 'Up next', 'Weight']],
    [true, ['Workout', 'Up next', 'Check-in', 'Weight']],
  ])('keeps the blocks in one order for every kind of day (phone: %s)', async (narrow, order) => {
    for (const now of [
      day(today, 'TODAY'),
      day(today, 'REST', rest),
      day(today, 'MISSED'),
      day(today, 'DONE', { session: session('COMPLETED') }),
    ]) {
      const { unmount } = setup({ narrow, now })
      await card('Weight')
      await card('Workout')
      await card('Check-in')
      const names = screen.getAllByRole('region').map((item) => item.getAttribute('aria-label'))
      expect(names.filter((name) => order.includes(name!))).toEqual(order)
      unmount()
      vi.restoreAllMocks()
    }
  })
})

describe('the week', () => {
  it('opens another day or week, and comes back to today', async () => {
    const { user, router, days } = setup()
    expect(screen.queryByRole('link', { name: 'Today' })).toBeNull()
    await user.click(await dayButton('Monday 5, Missed'))
    expect(at(router)).toBe('/?date=2026-01-05')
    await user.click(await link('Previous week'))
    expect(at(router)).toBe('/?date=2025-12-29')
    await waitFor(() => expect(days).toHaveBeenCalledWith({ from: '2025-12-29', to: '2026-01-04' }, expect.anything()))
    await user.click(await link('Today'))
    expect(at(router)).toBe('/')
  })

  it('shows today and the selected day apart, and keeps the focus on the pressed day', async () => {
    const { user } = setup()
    expect(await dayButton('Wednesday 7, today, Lower A, Gym')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Jan 5 – Jan 11')).toBeVisible()
    expect(screen.getByText('3 gym days').parentElement).toHaveTextContent('3 gym days left')
    for (const name of [
      'Tuesday 6, Lower A, Done',
      'Thursday 8, Upper B, Gym',
      'Friday 9, Rest',
      'Saturday 10, None',
      'Sunday 11, Lower A, Gym',
    ])
      expect(await dayButton(name)).toHaveAttribute('aria-pressed', 'false')

    const friday = await dayButton('Friday 9, Rest')
    await user.click(friday)
    expect(friday).toHaveAttribute('aria-pressed', 'true')
    expect(friday).toHaveFocus()
    expect(await screen.findByRole('heading', { name: /Rest on Friday\.\s+Lower A is on Sunday\./ })).toBeVisible()
  })

  const missed = { canMoveTo: '2026-01-09' }
  const moved = { status: 'MOVED', movedTo: '2026-01-09' } as const
  const weekWith = (monday: Partial<DashboardDay>, friday: Partial<DashboardDay> = {}) =>
    ({
      today: { date: today, dailyLog: null },
      week: [
        day('2026-01-05', 'MISSED', monday),
        day('2026-01-06', 'DONE'),
        day(today, 'TODAY'),
        day('2026-01-08', 'PLANNED'),
        day('2026-01-09', 'REST', { ...rest, ...friday }),
        day('2026-01-10', 'PLANNED'),
        day('2026-01-11', 'PLANNED'),
      ],
      body: { recentMetrics: [] },
    }) as unknown as Dashboard

  it('moves a missed gym day to the free day, and undoes it', async () => {
    const { user, dashboard } = setup({ url: '/?date=2026-01-05', monday: missed })
    const move = vi.spyOn(api, 'moveWorkout').mockImplementation(async (fromDate, toDate) => {
      dashboard.mockResolvedValue(weekWith(moved, { status: 'PLANNED', movedFrom: fromDate, workoutType: 'LOWER_A' }))
      return { fromDate, toDate, workoutType: 'LOWER_A' }
    })
    const undo = vi.spyOn(api, 'undoMove').mockImplementation(async () => {
      dashboard.mockResolvedValue(weekWith(missed))
    })
    expect(await screen.findByText(/Friday is free/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Move to Fri' }))
    expect(await screen.findByRole('heading', { name: /It’s on Friday now/ })).toBeVisible()
    expect(move).toHaveBeenCalledExactlyOnceWith('2026-01-05', '2026-01-09')
    expect(await dayButton('Monday 5, Moved')).toBeVisible()
    expect(await dayButton('Friday 9, Lower A, Gym')).toBeVisible()
    expect(await link('I did this')).toHaveAttribute('href', '/workout/2026-01-05?type=LOWER_A')

    const button = screen.getByRole('button', { name: 'Undo' })
    expect(button).toHaveFocus()
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'false'))
    await user.click(button)
    expect(await screen.findByText(/Friday is free/)).toBeVisible()
    expect(undo).toHaveBeenCalledExactlyOnceWith('2026-01-05')
    expect(await dayButton('Friday 9, Rest')).toBeVisible()
  })

  it('leaves the week as it was when a move cannot be saved, and says why', async () => {
    const { user } = setup({ url: '/?date=2026-01-05', monday: missed })
    vi.spyOn(api, 'moveWorkout').mockRejectedValue(new ApiError(400, 'Friday already holds another moved workout'))
    await user.click(await screen.findByRole('button', { name: 'Move to Fri' }))
    expect(await screen.findByText('Friday already holds another moved workout')).toBeVisible()
    expect(await dayButton('Monday 5, Missed')).toBeVisible()
    expect(await dayButton('Friday 9, Rest')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Move to Fri' })).toBeVisible()
  })

  it('offers no undo once the moved workout is done', async () => {
    setup({ url: '/?date=2026-01-05', monday: { ...moved, movedTo: '2026-01-06' } })
    expect(await screen.findByRole('heading', { name: /It’s on Tuesday now/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it.each([today, '2026-01-08'])('shows a status it does not know as a day without a plan (%s)', async (date) => {
    const odd = 'SOMETHING_NEW' as DashboardDay['status']
    setup({ url: date === today ? '/' : `/?date=${date}`, now: day(today, odd), thursday: { status: odd } })
    const button = await dayButton(date === today ? 'Wednesday 7, today, None' : 'Thursday 8, None')
    expect(button.querySelector('.mark-no_plan')).toBeInTheDocument()
    expect(button.querySelector('svg')).toBeNull()
    expect(await screen.findByRole('heading', { name: /No workout planned/ })).toBeVisible()
  })

  it('counts the gym days the strip shows, not only those done on a scheduled day', async () => {
    const { days } = setup({ url: '/?date=2026-09-06' })
    // Aug 31 to Sep 6, 2026: Upper and Legs were done on rest days, and Monday was logged as rest.
    const statuses = ['REST', 'MISSED', 'DONE', 'DONE', 'REST', 'MISSED', 'DONE'] as const
    days.mockResolvedValue(statuses.map((status, index) => day(shiftDate('2026-08-31', index), status)))
    expect(await dayButton('Sunday 6, Lower A, Done')).toBeVisible()
    expect(screen.getByText('3 workouts').parentElement).toHaveTextContent('3 workouts done')
  })

  it('does not open an address that is not a date', async () => {
    setup({ url: '/?date=2026-02-31' })
    expect(await screen.findByText('Date not found')).toBeVisible()
  })
})

describe('a saved check-in', () => {
  const usual = { sleepMinutes: 500, steps: 4000 }

  it('compares with the usual day, but never calls the steps of today too few', async () => {
    setup({ logs: { [today]: done }, metrics: [metric, { ...metric, id: 3, date: '2026-01-05', weightKg: 83 }], usual })
    const card = await saved()
    expect(await card.findByText('50m less than usual')).toBeVisible()
    expect(card.getByText('7h 30m')).toBeVisible()
    expect(card.getByText('Steps so far')).toBeVisible()
    expect(card.getByText('Usual day: 4,000')).toBeVisible()
    expect(card.getAllByText(/less than/)).toHaveLength(1)
    expect(card.getByText('Up from 83 kg on Jan 5')).toBeVisible()
    expect(card.getByText(/average of the 7 days before/)).toBeVisible()
  })

  it.each([
    [3000, '1,000 less than usual'],
    [4000, 'Same as usual'],
    [4500, '500 more than usual'],
  ])('compares %d steps of a past day', async (steps, words) => {
    const date = '2026-01-05'
    setup({ url: `/?date=${date}`, logs: { [date]: { ...done, date, steps } }, usual })
    const card = await saved()
    expect(await card.findByText(words)).toBeVisible()
    expect(card.getByText('Steps')).toBeVisible()
    expect(api.usual).toHaveBeenCalledWith(date, expect.anything())
  })

  it.each([
    ['too few days', { sleepMinutes: null, steps: null }],
    ['a failed request', new ApiError(500, 'No')],
  ])('shows only the numbers after %s', async (_, usual) => {
    setup({ logs: { [today]: { ...done, steps: null } }, usual })
    const card = await saved()
    await waitFor(() => expect(api.usual).toHaveBeenCalled())
    expect(card.getByText('7h 30m')).toBeVisible()
    expect(card.getByText('High')).toBeVisible()
    expect(card.getAllByText('Not yet')).toHaveLength(2)
    expect(card.queryByText(/usual/i)).toBeNull()
  })

  it.each([true, false])('shows an empty day with what is usual (phone: %s)', async (narrow) => {
    setup({ narrow, usual })
    await link('Check in')
    const empty = within(screen.getByRole('region', { name: 'Check-in' }))
    expect(await empty.findByText('Usual: 8h 20m')).toBeVisible()
    expect(empty.getByText('Usual day: 4,000')).toBeVisible()
    expect(empty.getAllByText('Not yet')).toHaveLength(4)
    expect(empty.getByRole('link', { name: 'Check in' })).toHaveAttribute('href', '/?check-in')
  })

  it('ends its bars at 10 hours and 10,000 steps', async () => {
    setup({ logs: { [today]: { ...done, sleepMinutes: 660, steps: 2500 } }, usual })
    await saved()
    await screen.findByText('2h 40m more than usual')
    const bars = [...document.querySelectorAll<HTMLElement>('.check-bar > *')]
    expect(bars.map((bar) => bar.style.getPropertyValue('--part'))).toEqual(['1', String(500 / 600), '0.25', '0.4'])
  })
})

describe('the check-in', () => {
  const open = '/?check-in'
  it('saves only a weight, and says what is left', async () => {
    const { user, addWeight, saveLog } = setup({ url: open })
    await user.type(await screen.findByLabelText('Weight (kg)'), '83.5')
    await user.click(save())
    expect(await screen.findByText('Weight saved. Sleep and energy left.', { selector: 'p' })).toBeVisible()
    expect(addWeight).toHaveBeenCalledWith({ date: today, weightKg: 83.5, waistCm: null, bodyFatPercentage: null })
    expect(saveLog).not.toHaveBeenCalled()
    expect(reload()).toBe(false)
  })

  it('sends what the form started from, closes when done and can be edited', async () => {
    const { user, saveLog, addWeight } = setup({ url: open, logs: { [today]: log } })
    expect(await screen.findByText('From Mi Fitness')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'High' }))
    expect(reload()).toBe(true)
    await user.click(save())
    expect((await saved()).getByText('9,000')).toBeVisible()
    expect(saveLog.mock.calls[0]![1]).toMatchObject({ energy: 'HIGH', steps: 3000, recoveryNotes: 'Fine ' })
    expect(saveLog.mock.calls[0]![2]).toMatchObject({ energy: null, steps: 3000, recoveryNotes: 'Fine ' })
    expect(addWeight).not.toHaveBeenCalled()
    await user.click(screen.getByRole('link', { name: 'Edit check-in' }))
    expect(await screen.findByRole('textbox', { name: 'Steps' })).toHaveValue('9000')
  })

  it('saves the times of a night across midnight, and fills only empty hours', async () => {
    const { user, saveLog } = setup({ url: open })
    await user.type(await screen.findByLabelText('Sleep time'), '23:30')
    await user.type(screen.getByLabelText('Wake time'), '06:00')
    expect(screen.getByText('Will be 6.5 h, from your times')).toBeVisible()
    await user.click(save())
    await waitFor(() =>
      expect(saveLog.mock.calls[0]![1]).toMatchObject({
        sleepStart: '2026-01-06T23:30:00',
        wakeTime: '2026-01-07T06:00:00',
        sleepMinutes: 390,
      }),
    )
  })

  it('keeps recorded hours when times are added, and refuses equal times', async () => {
    const { user, saveLog } = setup({ url: open, logs: { [today]: log } })
    await user.type(await screen.findByLabelText('Sleep time'), '06:00')
    await user.type(screen.getByLabelText('Wake time'), '06:00')
    await user.click(save())
    expect(await screen.findByText('Enter different sleep and wake times.')).toBeVisible()
    expect(saveLog).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText('Sleep time'))
    await user.type(screen.getByLabelText('Sleep time'), '00:15')
    await user.click(save())
    await waitFor(() =>
      expect(saveLog.mock.calls[0]![1]).toMatchObject({ sleepStart: '2026-01-07T00:15:00', sleepMinutes: 450 }),
    )
  })

  it('asks why only after a late bedtime, and the answer is optional', async () => {
    const { user, saveLog } = setup({ url: open })
    const bedtime = await screen.findByLabelText('Sleep time')
    await user.type(bedtime, '00:00')
    expect(screen.queryByRole('group', { name: 'Why so late?' })).not.toBeInTheDocument()
    await user.clear(bedtime)
    await user.type(bedtime, '00:01')
    await user.click(within(await screen.findByRole('group', { name: 'Why so late?' })).getByText('Couldn’t sleep'))
    await user.click(save())
    await waitFor(() =>
      expect(saveLog.mock.calls[0]![1]).toMatchObject({ sleepStart: '2026-01-07T00:01:00', lateReason: 'CANT_SLEEP' }),
    )
  })

  it('shows and keeps the times of the night', async () => {
    const times = { sleepStart: '2026-01-06T23:30:00', wakeTime: '2026-01-07T06:00:00', sleepMinutes: 380 }
    const { user, saveLog } = setup({ logs: { [today]: { ...done, ...times } } })
    expect((await saved()).getByText('11:30 PM to 6:00 AM')).toBeVisible()
    expect(screen.getByText('6h 20m')).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Edit check-in' }))
    expect(await screen.findByLabelText('Sleep time')).toHaveValue('23:30')
    await user.click(screen.getByRole('button', { name: 'Low' }))
    await user.click(save())
    await waitFor(() => expect(saveLog.mock.calls[0]![1]).toMatchObject(times))
  })

  it('says that an emptied field will be cleared, then sends it empty', async () => {
    const { user, saveLog } = setup({ url: open, logs: { [today]: log } })
    await user.clear(await screen.findByLabelText('Sleep (hours)'))
    expect(screen.getByText('Will be cleared')).toBeVisible()
    await user.click(save())
    await waitFor(() => expect(saveLog).toHaveBeenCalled())
    expect(saveLog.mock.calls[0]![1]).toMatchObject({ sleepMinutes: null, steps: 3000 })
  })

  it('corrects the day’s weight', async () => {
    const { user, fixWeight } = setup({ url: open, metrics: [metric] })
    const weight = await screen.findByLabelText('Weight (kg)')
    await user.clear(weight)
    await user.type(weight, '83')
    await user.click(save())
    await waitFor(() => expect(fixWeight).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 83 }), metric))
  })

  it('deletes an emptied weight only after asking, and names what goes', async () => {
    const { user, fixWeight, saveLog, measurements } = setup({ url: open, metrics: [{ ...metric, waistCm: 90 }] })
    const remove = vi.spyOn(api, 'deleteMeasurement').mockImplementation(async () => {
      measurements.mockResolvedValue([])
    })
    await user.clear(await screen.findByLabelText('Weight (kg)'))
    expect(screen.getByText('Will be deleted')).toBeVisible()
    await user.click(save())
    expect(await screen.findByRole('dialog')).toHaveAccessibleDescription(/Jan 7.*84 kg, waist 90 cm.*cannot be undone/)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(remove).not.toHaveBeenCalled()
    await user.click(save())
    await user.click(await screen.findByRole('button', { name: 'Delete weight' }))
    expect(await screen.findByText('Weight deleted.')).toBeVisible()
    expect(remove).toHaveBeenCalledExactlyOnceWith({ ...metric, waistCm: 90 })
    expect(await screen.findByRole('link', { name: 'Check in' })).toBeVisible()
    expect(fixWeight).not.toHaveBeenCalled()
    expect(saveLog).not.toHaveBeenCalled()
  })

  it('offers to add a weight again when it was deleted somewhere else', async () => {
    const { user, fixWeight, measurements, addWeight } = setup({ url: open, metrics: [metric] })
    fixWeight.mockRejectedValue(new ApiError(404, 'Not found'))
    const weight = await screen.findByLabelText('Weight (kg)')
    await user.clear(weight)
    await user.type(weight, '83')
    measurements.mockResolvedValue([])
    await user.click(save())
    expect(await screen.findByText(/was deleted somewhere else/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(addWeight).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 83 })))
  })

  it('keeps the part that was not saved, and sends only that again', async () => {
    const { user, addWeight, saveLog } = setup({ url: open })
    saveLog.mockRejectedValueOnce(new ApiError(0, 'No connection.'))
    await user.type(await screen.findByLabelText('Weight (kg)'), '83')
    await user.type(screen.getByRole('textbox', { name: 'Steps' }), '5000')
    await user.click(save())
    expect(await screen.findByText('Sleep, energy and the rest were not saved. No connection.')).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Steps' })).toHaveValue('5000')
    expect(reload()).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(saveLog).toHaveBeenCalledTimes(2))
    expect(addWeight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(reload()).toBe(false))
  })

  it('needs a weight for a waist or body fat', async () => {
    const { user, addWeight } = setup({ url: open })
    await user.click(await screen.findByRole('button', { name: 'Waist, body fat' }))
    await user.type(await screen.findByLabelText('Waist (cm)'), '90')
    await user.click(save())
    expect(await screen.findByText('Enter a value.')).toBeVisible()
    expect(addWeight).not.toHaveBeenCalled()
  })

  it('asks before changing the day or going back, and keeps what was typed', async () => {
    const { user, router } = setup({ url: open })
    const steps = await screen.findByRole('textbox', { name: 'Steps' })
    await user.type(steps, '1')
    await user.click(await dayButton(/^Monday 5/))
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
    expect(at(router)).toBe(open)
    expect(steps).toHaveValue('1')
    await act(() => router.navigate(-1))
    await user.click(await screen.findByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(at(router)).toBe('/before'))
  })

  it('does not ask when a change was undone', async () => {
    const { user, router } = setup({ url: open })
    await user.type(await screen.findByRole('textbox', { name: 'Steps' }), '1{Backspace}')
    expect(reload()).toBe(false)
    await user.click(await dayButton(/^Monday 5/))
    expect(at(router)).toBe('/?date=2026-01-05')
  })

  it('opens a sheet on a phone, and closes it once saved', async () => {
    const { user, router, addWeight } = setup({ narrow: true })
    await user.click(await link(/^Check in/))
    expect(at(router)).toBe('/?check-in')
    await user.type(await screen.findByLabelText('Weight (kg)'), '83')
    await user.click(save())
    await waitFor(() => expect(addWeight).toHaveBeenCalled())
    await waitFor(() => expect(at(router)).toBe('/'))
    expect(await screen.findByText('Weight saved. Sleep and energy left.', { selector: 'p' })).toBeVisible()
  })

  it('opens and focuses the weight from a widget or Ctrl K', async () => {
    setup({ url: '/?check-in', logs: { [today]: done } })
    await waitFor(() => expect(screen.getByLabelText('Weight (kg)')).toHaveFocus())
  })
})
