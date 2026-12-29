import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import type { Routine, TrainingPlan, Workout } from '../../api/contracts'
import { makeQueryClient } from '../../api/queries'
import { WorkoutLogger } from './WorkoutLogger'

const plan = (type: string, name: string) =>
  ({ workoutType: type, exercises: [{ name, sets: 1, reps: '8' }] }) as unknown as TrainingPlan
const press = { exerciseName: 'Press', sets: [{ weightKg: 20, reps: 8, setNumber: 1, rir: null, warmup: false }] }

function open(url = '/workouts?log=2026-12-10') {
  const router = createMemoryRouter(
    [
      { path: '/workouts', element: <WorkoutLogger date="2026-12-10" type="UPPER_B" /> },
      { path: '*', element: <p>Elsewhere</p> },
    ],
    { initialEntries: [url] },
  )
  const view = render(
    <QueryClientProvider client={makeQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...view, router }
}
const press20 = async () => {
  fireEvent.change(await screen.findByLabelText('weight'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log set 1' }))
  await screen.findByText('Saved on this phone')
}
const finish = () => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish' })[0]!)
  fireEvent.click(screen.getByRole('button', { name: 'Save workout' }))
}

beforeEach(() => {
  localStorage.clear()
  window.scrollTo = vi.fn()
  vi.spyOn(api, 'lastExercise').mockResolvedValue(null)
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
  const first = open()
  await press20()
  first.unmount()

  const { router } = open()
  await screen.findByRole('button', { name: 'Change set 1, 20 × 8' })
  finish()
  await waitFor(() => expect(router.state.location.pathname).toBe('/workouts/new'))
  expect(create.mock.calls[0]![0]).toMatchObject({ status: 'COMPLETED', exercises: [press] })
  expect(create.mock.calls[0]![0].clientId).toBeTruthy()
  expect(localStorage.getItem('body-dashboard-workout')).toBe('')
})

it('refuses a set without a weight', async () => {
  open()
  const log = await screen.findByRole('button', { name: 'Log set 1' })
  await waitFor(() => expect(log).toBeEnabled())
  fireEvent.click(log)
  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a value.')
  expect(localStorage.getItem('body-dashboard-workout')).toBeNull()
})

it('says so when a set could not be saved', async () => {
  open()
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
  const { router } = open('/workouts?log=2026-12-10&id=8')
  await press20()
  finish()
  await waitFor(() => expect(router.state.location.pathname).toBe('/workouts/8'))
  expect(update).toHaveBeenCalledWith(
    '8',
    expect.objectContaining({ exercises: [{ ...press, orderIndex: 1 }] }),
    record,
  )
  expect(status).toHaveBeenCalledWith('8', 'COMPLETED')
  expect(create).not.toHaveBeenCalled()
})

it('keeps the sets as a new record when the planned one was completed elsewhere', async () => {
  const record = { id: 8, status: 'PLANNED', workoutType: 'UPPER_B', notes: null, exercises: [] } as unknown as Workout
  vi.spyOn(api, 'workout').mockResolvedValue(record)
  vi.spyOn(api, 'updateWorkout').mockRejectedValue(new ApiError(409, 'Already completed'))
  const create = vi.spyOn(api, 'createWorkout').mockResolvedValue({ ...record, id: 9 })
  const { router } = open('/workouts?log=2026-12-10&id=8')
  await press20()
  finish()
  await waitFor(() => expect(router.state.location.pathname).toBe('/workouts/9'))
  expect(create).toHaveBeenCalledOnce()
})

it('switches to another workout’s exercises and keeps what was logged', async () => {
  open()
  await press20()
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish' })[0]!)
  await screen.findByRole('option', { name: 'Lower A' })
  fireEvent.change(screen.getByLabelText('Workout type'), { target: { value: 'LOWER_A' } })
  expect(await screen.findByRole('heading', { name: 'Lower A' })).toBeVisible()
  expect(screen.getByRole('button', { name: /Press ?20 × 8/ })).toBeVisible()
  expect(screen.getByRole('button', { name: /Squat ?No sets logged/ })).toBeVisible()
})
