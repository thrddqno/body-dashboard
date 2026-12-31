import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tooltip } from 'radix-ui'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { api, ApiError } from '../api/client'
import type { DailyLog, Dashboard, DashboardDay, Measurement, TrainingPlan, Workout } from '../api/contracts'
import { makeQueryClient } from '../api/queries'
import type { WorkoutDraft } from '../features/workout-logger/draft'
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
  ...over,
})
const rest = { plannedWorkoutType: 'REST', workoutType: 'REST' }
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
}: {
  now?: DashboardDay
  url?: string
  logs?: Record<string, DailyLog>
  metrics?: Measurement[]
  narrow?: boolean
  draft?: WorkoutDraft
  workouts?: Workout[]
} = {}) {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: narrow && media.includes('max-width'),
    addEventListener() {},
    removeEventListener() {},
  }))
  localStorage.clear()
  if (draft) localStorage.setItem('body-dashboard-workout', JSON.stringify(draft))
  const week = [
    day('2026-01-05', 'MISSED', { workoutType: 'UPPER_A', plannedWorkoutType: 'UPPER_A' }),
    day('2026-01-06', 'DONE', { session: session('COMPLETED', { id: 7, date: '2026-01-06' }) }),
    now,
    day('2026-01-08', 'PLANNED', { workoutType: 'UPPER_B', plannedWorkoutType: 'UPPER_B' }),
    day('2026-01-09', 'REST', rest),
    day('2026-01-10', 'NO_PLAN', { workoutType: null, plannedWorkoutType: null }),
    day('2026-01-11', 'PLANNED'),
  ]
  vi.spyOn(api, 'latestAnalysis').mockResolvedValue(null)
  vi.spyOn(api, 'habitTargets').mockResolvedValue([
    { startsOn: '2026-01-01', sleep: { WEDNESDAY: { bedtime: '23:00:00', wakeTime: '06:30:00' } }, dailySteps: null },
  ])
  const spies = {
    dashboard: vi.spyOn(api, 'dashboard').mockResolvedValue({
      today: { date: today, dailyLog: null },
      week,
      body: { recentMetrics: metrics },
    } as unknown as Dashboard),
    days: vi
      .spyOn(api, 'days')
      .mockImplementation(({ from }) => Promise.resolve(from > today ? week.slice(3) : [day(from, 'MISSED')])),
    plan: vi.spyOn(api, 'plan').mockResolvedValue({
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
          exercises: [{ sets: [{}, {}] }] as unknown as Workout['exercises'],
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
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <Tooltip.Provider>
        <RouterProvider router={router} />
        <Toaster />
      </Tooltip.Provider>
    </QueryClientProvider>,
  )
  return { ...spies, router, user: userEvent.setup() }
}
const at = (router: ReturnType<typeof setup>['router']) => router.state.location.pathname + router.state.location.search
const card = (name: string) => screen.findByRole('region', { name })
const link = (name: string | RegExp) => screen.findByRole('link', { name })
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

describe('the workout card', () => {
  it.each([true, false])('starts today’s workout, or changes it first (phone: %s)', async (narrow) => {
    const { user, router } = setup({ narrow, now: day(today, 'TODAY', { session: session('PLANNED') }) })
    expect(await link('Start workout')).toHaveAttribute('href', `/workout/${today}?type=LOWER_A&start`)
    expect(await screen.findByText(/2 exercises · starts with Leg Press/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'More for this workout' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Change workout' }))
    expect(at(router)).toBe(`/workout/${today}?type=LOWER_A`)
  })

  it.each([
    ['Rest today instead', { workoutType: 'REST', status: 'COMPLETED' }],
    ['Mark as missed', { workoutType: 'LOWER_A', status: 'MISSED' }],
  ])('%s', async (name, record) => {
    const { user, addWorkout } = setup()
    await user.click(await screen.findByRole('button', { name: 'More for this workout' }))
    await user.click(await screen.findByRole('menuitem', { name }))
    await waitFor(() => expect(addWorkout).toHaveBeenCalledWith(expect.objectContaining({ date: today, ...record })))
  })

  it.each([true, false])('continues or finishes a workout in progress (phone: %s)', async (narrow) => {
    const exercises = [{ name: 'Leg Press', plan: { sets: 3 }, targets: [], sets: [{ weightKg: 1, reps: 1 }] }]
    const draft = { date: today, type: 'LOWER_A', exercises, current: 0, startedAt: new Date().toISOString() }
    setup({ narrow, draft: draft as unknown as WorkoutDraft })
    expect(await screen.findByText(/1 of 3 sets/)).toBeVisible()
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

  it('shows a finished workout in one line, and says when all is done', async () => {
    setup({
      now: day(today, 'DONE', { session: session('COMPLETED') }),
      logs: { [today]: done },
      metrics: [metric],
    })
    expect(await link(/Lower A · 2 sets · 1,234 kg · 1 new record · 58 min/)).toHaveAttribute(
      'href',
      '/training/workouts/8',
    )
    expect(await screen.findByText(/84 kg · 7\.5 h · 3,000 steps · Energy high/)).toBeVisible()
    expect(await screen.findByText('All done. Next: Upper B, tomorrow.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Save check-in' })).toBeNull()
  })

  it('shows the AI advice on today only', async () => {
    const { router } = setup()
    expect(await screen.findByRole('heading', { name: 'Your plan this week' })).toBeVisible()
    await act(() => router.navigate('/?date=2026-01-05'))
    await card('Workout')
    expect(screen.queryByRole('heading', { name: 'Your plan this week' })).toBeNull()
  })

  it('offers the missed workout on a rest day, until it was made up', async () => {
    setup({ now: day(today, 'REST', rest) })
    const region = await card('Workout')
    expect(await within(region).findByText('Next: Upper B, tomorrow')).toBeVisible()
    expect(await link('Do Upper A today (missed Monday)')).toHaveAttribute(
      'href',
      `/workout/${today}?type=UPPER_A&start`,
    )
    expect(await link('Do a workout anyway')).toHaveAttribute('href', `/workout/${today}`)
  })

  it('makes up, logs or explains a missed day', async () => {
    const { user, addWorkout } = setup({ url: '/?date=2026-01-05' })
    expect(await screen.findByText('Missed · Monday')).toBeVisible()
    expect((await card('Workout')).querySelector('.exercise-figure')).toBeInTheDocument()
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

  it('only shows the plan of a coming day', async () => {
    setup({ url: '/?date=2026-01-08' })
    expect(await screen.findByText('Planned for tomorrow')).toBeVisible()
    expect((await card('Workout')).querySelector('.exercise-figure')).toBeInTheDocument()
    expect(await screen.findByText('Leg Press')).toBeVisible()
    expect(screen.queryByRole('link', { name: /start|log/i })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Check-in' })).toBeNull()
  })

  it('starts something on a day without a plan', async () => {
    setup({ now: day(today, 'NO_PLAN', { workoutType: null, plannedWorkoutType: null }) })
    expect(await link('Start a workout')).toHaveAttribute('href', `/workout/${today}`)
    expect(await link('Plan my week')).toHaveAttribute('href', '/training')
  })
})

describe('the week', () => {
  it('opens another day or week, and comes back to today', async () => {
    const { user, router, days } = setup()
    expect(screen.queryByRole('link', { name: 'Today' })).toBeNull()
    await user.click(await link(/^Monday, January 5, 2026, Upper A, Missed/))
    expect(at(router)).toBe('/?date=2026-01-05')
    await user.click(await link('Previous week'))
    expect(at(router)).toBe('/?date=2025-12-29')
    await waitFor(() => expect(days).toHaveBeenCalledWith({ from: '2025-12-29', to: '2026-01-04' }, expect.anything()))
    await user.click(await link('Today'))
    expect(at(router)).toBe('/')
  })

  it('does not open an address that is not a date', async () => {
    setup({ url: '/?date=2026-02-31' })
    expect(await screen.findByText('Date not found')).toBeVisible()
  })
})

describe('the check-in', () => {
  it('saves only a weight, and says what is left', async () => {
    const { user, addWeight, saveLog } = setup()
    await user.type(await screen.findByLabelText('Weight (kg)'), '83.5')
    await user.click(save())
    expect(await screen.findByText('Weight saved. Sleep and energy left.', { selector: 'p' })).toBeVisible()
    expect(addWeight).toHaveBeenCalledWith({ date: today, weightKg: 83.5, waistCm: null, bodyFatPercentage: null })
    expect(saveLog).not.toHaveBeenCalled()
    expect(reload()).toBe(false)
  })

  it('sends what the form started from, closes when done and can be edited', async () => {
    const { user, saveLog, addWeight } = setup({ logs: { [today]: log } })
    expect(await screen.findByText('From Mi Fitness')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'High' }))
    expect(reload()).toBe(true)
    await user.click(save())
    expect(await screen.findByText(/7\.5 h · 9,000 steps · Energy high/)).toBeVisible()
    expect(saveLog.mock.calls[0]![1]).toMatchObject({ energy: 'HIGH', steps: 3000, recoveryNotes: 'Fine ' })
    expect(saveLog.mock.calls[0]![2]).toMatchObject({ energy: null, steps: 3000, recoveryNotes: 'Fine ' })
    expect(addWeight).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Edit check-in' }))
    expect(await screen.findByLabelText('Steps')).toHaveValue('9000')
  })

  it('saves the times of a night across midnight, and fills only empty hours', async () => {
    const { user, saveLog } = setup()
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
    const { user, saveLog } = setup({ logs: { [today]: log } })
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
    const { user, saveLog } = setup()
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
    expect(await screen.findByText(/^11:30 PM to 6:00 AM, 6h 20m asleep · /)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Edit check-in' }))
    expect(await screen.findByLabelText('Sleep time')).toHaveValue('23:30')
    await user.click(screen.getByRole('button', { name: 'Low' }))
    await user.click(save())
    await waitFor(() => expect(saveLog.mock.calls[0]![1]).toMatchObject(times))
  })

  it('says that an emptied field will be cleared, then sends it empty', async () => {
    const { user, saveLog } = setup({ logs: { [today]: log } })
    await user.clear(await screen.findByLabelText('Sleep (hours)'))
    expect(screen.getByText('Will be cleared')).toBeVisible()
    await user.click(save())
    await waitFor(() => expect(saveLog).toHaveBeenCalled())
    expect(saveLog.mock.calls[0]![1]).toMatchObject({ sleepMinutes: null, steps: 3000 })
  })

  it('corrects the day’s weight', async () => {
    const { user, fixWeight } = setup({ metrics: [metric] })
    const weight = await screen.findByLabelText('Weight (kg)')
    await user.clear(weight)
    await user.type(weight, '83')
    await user.click(save())
    await waitFor(() => expect(fixWeight).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 83 }), metric))
  })

  it('deletes an emptied weight only after asking, and names what goes', async () => {
    const { user, fixWeight, saveLog, measurements } = setup({ metrics: [{ ...metric, waistCm: 90 }] })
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
    expect(screen.getByLabelText('Weight (kg)')).toHaveValue('')
    expect(save()).toBeDisabled()
    expect(fixWeight).not.toHaveBeenCalled()
    expect(saveLog).not.toHaveBeenCalled()
  })

  it('offers to add a weight again when it was deleted somewhere else', async () => {
    const { user, fixWeight, measurements, addWeight } = setup({ metrics: [metric] })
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
    const { user, addWeight, saveLog } = setup()
    saveLog.mockRejectedValueOnce(new ApiError(0, 'No connection.'))
    await user.type(await screen.findByLabelText('Weight (kg)'), '83')
    await user.type(screen.getByLabelText('Steps'), '5000')
    await user.click(save())
    expect(await screen.findByText('Sleep, energy and the rest were not saved. No connection.')).toBeVisible()
    expect(screen.getByLabelText('Steps')).toHaveValue('5000')
    expect(reload()).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(saveLog).toHaveBeenCalledTimes(2))
    expect(addWeight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(reload()).toBe(false))
  })

  it('needs a weight for a waist or body fat', async () => {
    const { user, addWeight } = setup()
    await user.click(await screen.findByRole('button', { name: 'Waist, body fat' }))
    await user.type(await screen.findByLabelText('Waist (cm)'), '90')
    await user.click(save())
    expect(await screen.findByText('Enter a value.')).toBeVisible()
    expect(addWeight).not.toHaveBeenCalled()
  })

  it('asks before changing the day or going back, and keeps what was typed', async () => {
    const { user, router } = setup()
    const steps = await screen.findByLabelText('Steps')
    await user.type(steps, '1')
    await user.click(await link(/^Monday, January 5/))
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
    expect(at(router)).toBe('/')
    expect(steps).toHaveValue('1')
    await act(() => router.navigate(-1))
    await user.click(await screen.findByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(at(router)).toBe('/before'))
  })

  it('does not ask when a change was undone', async () => {
    const { user, router } = setup()
    await user.type(await screen.findByLabelText('Steps'), '1{Backspace}')
    expect(reload()).toBe(false)
    await user.click(await link(/^Monday, January 5/))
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
    expect(await screen.findByText('Weight saved. Sleep and energy left.', { selector: 'span' })).toBeVisible()
  })

  it('opens and focuses the weight from a widget or Ctrl K', async () => {
    setup({ url: '/?check-in', logs: { [today]: done } })
    await waitFor(() => expect(screen.getByLabelText('Weight (kg)')).toHaveFocus())
  })
})
