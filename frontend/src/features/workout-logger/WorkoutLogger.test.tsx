import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import type { Routine, TrainingPlan, Workout } from '../../api/contracts'
import { makeQueryClient } from '../../api/queries'
import { localDate } from '../../utils/format'
import type { WorkoutDraft } from './draft'
import { WorkoutLogger } from './WorkoutLogger'

const plan = (type: string, name: string) =>
  ({ workoutType: type, exercises: [{ name, sets: 1, reps: '8' }] }) as unknown as TrainingPlan
const press = { exerciseName: 'Press', sets: [{ weightKg: 20, reps: 8, setNumber: 1, rir: null, warmup: false }] }

function view(url = '/workout/2026-12-10', date = '2026-12-10', type = 'UPPER_B') {
  const router = createMemoryRouter(
    [
      { path: '/workout/:date', element: <WorkoutLogger date={date} type={type || undefined} /> },
      { path: '*', element: <p>Elsewhere</p> },
    ],
    { initialEntries: [url] },
  )
  const screens = render(
    <QueryClientProvider client={makeQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...screens, router }
}
/** Past days are logged, today is started. */
const start = async (name = 'Log workout') => fireEvent.click(await screen.findByRole('button', { name }))
async function open(url?: string) {
  const opened = view(url)
  await start()
  return opened
}
const stored = () => JSON.parse(localStorage.getItem('body-dashboard-workout') || 'null') as WorkoutDraft | null
const press20 = async () => {
  fireEvent.change(await screen.findByLabelText('weight'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log set 1' }))
  await screen.findByText('Saved in this browser')
}
const finish = () => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish' })[0]!)
  fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
}

beforeEach(() => {
  localStorage.clear()
  window.scrollTo = vi.fn()
  vi.spyOn(api, 'lastExercise').mockResolvedValue(null)
  vi.spyOn(api, 'workouts').mockResolvedValue([])
  vi.spyOn(api, 'routines').mockResolvedValue([
    { id: '1', name: 'LOWER_A', exercises: [], archived: false },
  ] as unknown as Routine[])
  vi.spyOn(api, 'plan').mockImplementation((_, type) =>
    Promise.resolve(type === 'LOWER_A' ? plan('LOWER_A', 'Squat') : plan('UPPER_B', 'Press')),
  )
})
afterEach(() => vi.restoreAllMocks())

it('keeps a logged set after the app is closed, and forgets it once saved', async () => {
  const create = vi.spyOn(api, 'createWorkout').mockResolvedValue({ id: 'new', workoutType: 'UPPER_B' } as Workout)
  const first = await open()
  await press20()
  first.unmount()

  const { router } = view()
  await screen.findByRole('button', { name: 'Change set 1, 20 × 8' })
  finish()
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(create.mock.calls[0]![0]).toMatchObject({ status: 'COMPLETED', exercises: [press] })
  expect(create.mock.calls[0]![0].clientId).toBeTruthy()
  expect(localStorage.getItem('body-dashboard-workout')).toBe('')
})

it('refuses a set without a weight', async () => {
  await open()
  const log = await screen.findByRole('button', { name: 'Log set 1' })
  await waitFor(() => expect(log).toBeEnabled())
  fireEvent.click(log)
  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a value.')
  expect(stored()?.exercises[0]?.sets).toEqual([])
})

it('says so when a set could not be saved', async () => {
  await open()
  fireEvent.change(await screen.findByLabelText('weight'), { target: { value: '20' } })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  fireEvent.click(screen.getByRole('button', { name: 'Log set 1' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
})

it('completes the planned record it was opened from', async () => {
  const record = { id: 8, status: 'PLANNED', workoutType: 'UPPER_B', notes: null, exercises: [] } as unknown as Workout
  vi.spyOn(api, 'workout').mockResolvedValue(record)
  const update = vi.spyOn(api, 'updateWorkout').mockResolvedValue(record)
  const status = vi.spyOn(api, 'updateStatus').mockResolvedValue({ ...record, status: 'COMPLETED' })
  const create = vi.spyOn(api, 'createWorkout')
  const { router } = await open('/workout/2026-12-10?id=8')
  await press20()
  finish()
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(update).toHaveBeenCalledWith(
    '8',
    expect.objectContaining({ exercises: [{ ...press, orderIndex: 1 }] }),
    record,
  )
  expect(status).toHaveBeenCalledWith('8', 'COMPLETED')
  expect(create).not.toHaveBeenCalled()
})

it('finds the day’s own planned record, for the widget and Ctrl K', async () => {
  const record = { id: 8, date: '2026-12-10', workoutType: 'UPPER_B', notes: null, exercises: [] }
  const other = { ...record, id: 7, workoutType: 'LOWER_A', status: 'PLANNED' }
  vi.spyOn(api, 'workouts').mockResolvedValue([other, { ...record, status: 'MISSED' }] as unknown as Workout[])
  const update = vi.spyOn(api, 'updateWorkout').mockResolvedValue({ ...record, id: 8 } as unknown as Workout)
  vi.spyOn(api, 'updateStatus').mockResolvedValue({ ...record, id: 8, status: 'COMPLETED' } as unknown as Workout)
  await open()
  await press20()
  finish()
  await waitFor(() => expect(update).toHaveBeenCalledWith('8', expect.anything(), expect.anything()))
})

it('starts at once from Today’s card, which was the preview', async () => {
  const today = localDate()
  const { router } = view(`/workout/${today}?start`, today)
  await screen.findByRole('button', { name: 'Log set 1' })
  await waitFor(() => expect(stored()?.startedAt).toBeTruthy())
  expect(router.state.location.search).toBe('')
})

it('does not start a second workout by itself on a day that has a finished one', async () => {
  const today = localDate()
  const finished = { id: 9, date: today, workoutType: 'UPPER_B', status: 'COMPLETED', exercises: [] }
  vi.spyOn(api, 'workouts').mockResolvedValue([finished] as unknown as Workout[])
  view(`/workout/${today}?start`, today, '')
  await screen.findByRole('button', { name: 'Start workout' })
  expect(stored()?.startedAt).toBeUndefined()
})

it('lists the exercises beside the sets on a wide screen, and keeps the keyboard on the weight', async () => {
  vi.spyOn(api, 'plan').mockResolvedValue({
    workoutType: 'UPPER_B',
    exercises: [
      { name: 'Press', sets: 1, reps: '8' },
      { name: 'Row', sets: 2, reps: '8' },
    ],
  } as unknown as TrainingPlan)
  await open()
  await waitFor(() => expect(screen.getByLabelText('weight')).toHaveFocus())
  await press20()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next: Row' })).toHaveFocus())
  fireEvent.click(screen.getByRole('button', { name: /^Row/ }))
  expect(await screen.findByRole('heading', { name: 'Row' })).toBeVisible()
  await waitFor(() => expect(screen.getByLabelText('weight')).toHaveFocus())
})

it('follows sets logged in another tab instead of writing over them', async () => {
  await open()
  await press20()
  const other = stored()!
  other.exercises[0]!.sets = [...other.exercises[0]!.sets, { ...other.exercises[0]!.sets[0]!, weightKg: 25 }]
  localStorage.setItem('body-dashboard-workout', JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: 'body-dashboard-workout' }))
  expect(await screen.findByRole('button', { name: 'Change set 2, 25 × 8' })).toBeVisible()
})

it('does not suggest a duration for a workout that was left running', async () => {
  const today = localDate()
  const running = view(`/workout/${today}`, today)
  await start('Start workout')
  await press20()
  running.unmount()
  const startedAt = new Date(Date.now() - 7 * 3_600_000).toISOString()
  localStorage.setItem('body-dashboard-workout', JSON.stringify({ ...stored(), startedAt }))
  view(`/workout/${today}?finish`, today)
  expect(await screen.findByLabelText('Duration (minutes)')).toHaveValue('')
})

it('keeps the sets as a new record when the planned one was completed elsewhere', async () => {
  const record = { id: 8, status: 'PLANNED', workoutType: 'UPPER_B', notes: null, exercises: [] } as unknown as Workout
  vi.spyOn(api, 'workout').mockResolvedValue(record)
  vi.spyOn(api, 'updateWorkout').mockRejectedValue(new ApiError(409, 'Already completed'))
  const create = vi.spyOn(api, 'createWorkout').mockResolvedValue({ ...record, id: 9 })
  const { router } = await open('/workout/2026-12-10?id=8')
  await press20()
  finish()
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(create).toHaveBeenCalledOnce()
})

it('switches to another workout’s exercises and keeps what was logged', async () => {
  await open()
  await press20()
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish' })[0]!)
  await screen.findByRole('option', { name: 'Lower A' })
  fireEvent.change(screen.getByLabelText('Workout type'), { target: { value: 'LOWER_A' } })
  expect(await screen.findByRole('heading', { name: 'Lower A' })).toBeVisible()
  expect(screen.getByRole('button', { name: /Press ?20 × 8/ })).toBeVisible()
  expect(screen.getByRole('button', { name: /Squat ?No sets logged/ })).toBeVisible()
})

it('starts nothing until Start is pressed', async () => {
  const { unmount } = view()
  await screen.findByRole('button', { name: 'Log workout' })
  expect(screen.getByText('Press')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Finish workout' })).not.toBeInTheDocument()
  unmount()
  expect(stored()).toBeNull()
})

it('times today’s workout from Start, and keeps it running without any sets', async () => {
  const today = localDate()
  const first = view(`/workout/${today}`, today)
  await start('Start workout')
  expect(await screen.findByRole('timer')).toHaveTextContent('0:00')
  await waitFor(() => expect(stored()?.startedAt).toBeTruthy())
  first.unmount()

  const started = stored()!
  localStorage.setItem(
    'body-dashboard-workout',
    JSON.stringify({ ...started, startedAt: new Date(Date.now() - 55 * 60_000).toISOString() }),
  )
  const create = vi.spyOn(api, 'createWorkout').mockResolvedValue({ id: 'new' } as unknown as Workout)
  view(`/workout/${today}`, today)
  expect(await screen.findByRole('timer')).toHaveTextContent(/^55:0/)
  await press20()
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish' })[0]!)
  expect(screen.getByLabelText('Duration (minutes)')).toHaveValue('55')
  fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
  await waitFor(() => expect(create.mock.calls[0]?.[0].durationMinutes).toBe(55))
  await waitFor(() => expect(stored()).toBeNull())
})

it('saves a corrected duration and refuses an impossible one', async () => {
  const create = vi.spyOn(api, 'createWorkout').mockResolvedValue({ id: 'new' } as unknown as Workout)
  await open()
  await press20()
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish' })[0]!)
  const duration = screen.getByLabelText('Duration (minutes)')
  expect(duration).toHaveValue('')
  fireEvent.change(duration, { target: { value: '1441' } })
  expect(screen.getByRole('button', { name: 'Finish workout' })).toBeDisabled()
  fireEvent.change(duration, { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
  await waitFor(() => expect(create.mock.calls[0]?.[0].durationMinutes).toBe(40))
})

it('discards a workout without sets', async () => {
  const { router } = await open()
  await waitFor(() => expect(stored()).not.toBeNull())
  fireEvent.click(screen.getAllByRole('button', { name: /exercise 1 of/ })[0]!)
  fireEvent.click(screen.getByRole('button', { name: 'Discard workout' }))
  await screen.findByText('Nothing was logged in it.')
  fireEvent.click(screen.getByRole('button', { name: 'Discard workout' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(stored()).toBeNull()
})

it('opens a workout saved before workouts were timed', async () => {
  const first = await open()
  await press20()
  first.unmount()
  expect(stored()).not.toHaveProperty('startedAt')
  view()
  expect(await screen.findByRole('button', { name: 'Change set 1, 20 × 8' })).toBeVisible()
  expect(screen.queryByRole('timer')).not.toBeInTheDocument()
})
