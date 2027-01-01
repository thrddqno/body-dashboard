import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Routine, TrainingPlan, Workout } from '../api/contracts'
import { queries } from '../api/queries'
import { WorkoutDetailPage } from './WorkoutDetailPage'
const workout = {
  id: 1,
  date: '2026-12-12',
  workoutType: 'UPPER_B',
  status: 'PLANNED',
  notes: null,
  exercises: [],
} as unknown as Workout
const plan = { workoutType: 'UPPER_B', exercises: [{ name: 'Cable Curl', sets: 2 }] } as TrainingPlan
afterEach(() => vi.restoreAllMocks())
function setup(record = workout, all: Workout[] = []) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  cache.setQueryData(queries.workout('1').queryKey, record)
  cache.setQueryData(queries.workouts().queryKey, all)
  const routines = ['LOWER_A', 'LOWER_B'].map((name) => ({ id: name, name, exercises: [], archived: false }))
  cache.setQueryData(queries.routines().queryKey, routines as unknown as Routine[])
  const router = createMemoryRouter(
    [
      { path: '/training/workouts/:id', element: <WorkoutDetailPage /> },
      { path: '/training/history', element: <p>History</p> },
    ],
    { initialEntries: ['/training/workouts/1'] },
  )
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
it('switches suggestions to the selected type and omits untouched suggestions on save', async () => {
  const getPlan = vi
    .spyOn(api, 'plan')
    .mockResolvedValueOnce(plan)
    .mockResolvedValue({ ...plan, workoutType: 'LOWER_A', exercises: [{ name: 'Leg Press', sets: 3 }] } as TrainingPlan)
  const save = vi.spyOn(api, 'updateWorkout').mockResolvedValue(workout)
  const user = setup()
  expect(getPlan).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  expect(await screen.findByRole('textbox', { name: 'Exercise name' })).toHaveValue('Cable Curl')
  expect(getPlan).toHaveBeenCalledWith(workout.date, workout.workoutType, expect.any(AbortSignal))
  await user.selectOptions(screen.getByRole('combobox', { name: 'Workout type' }), 'LOWER_A')
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Exercise name' })).toHaveValue('Leg Press'))
  expect(getPlan).toHaveBeenCalledTimes(2)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      '1',
      expect.objectContaining({ exercises: [], workoutType: 'LOWER_A' }),
      expect.objectContaining({ id: 1 }),
    ),
  )
})
it('allows editing without suggestions when the plan fails to load', async () => {
  vi.spyOn(api, 'plan').mockRejectedValue(new Error('Plan unavailable'))
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Edit without plan suggestions' }))
  expect(screen.getByText('Add an exercise to start entering sets.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
})
it('preserves renamed suggestions and the training draft through Rest', async () => {
  vi.spyOn(api, 'plan')
    .mockResolvedValueOnce(plan)
    .mockResolvedValue({ ...plan, workoutType: 'LOWER_A', exercises: [{ name: 'Leg Press', sets: 3 }] } as TrainingPlan)
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  const name = await screen.findByRole('textbox', { name: 'Exercise name' })
  await user.clear(name)
  await user.type(name, 'My curl')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Workout type' }), 'REST')
  expect(screen.queryByRole('textbox', { name: 'Exercise name' })).toBeNull()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Workout type' }), 'LOWER_A')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled())
  expect(screen.getByRole('textbox', { name: 'Exercise name' })).toHaveValue('My curl')
  expect(screen.getByRole('option', { name: 'Leg Press' })).toBeInTheDocument()
})
it('keeps the draft on failure and removes blank suggestions only after Continue', async () => {
  vi.spyOn(api, 'plan').mockResolvedValueOnce(plan).mockRejectedValue(new Error('Plan unavailable'))
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await screen.findByRole('textbox', { name: 'Exercise name' })
  await user.selectOptions(screen.getByRole('combobox', { name: 'Workout type' }), 'LOWER_A')
  const proceed = await screen.findByRole('button', { name: 'Continue without suggestions' })
  expect(screen.getByRole('textbox', { name: 'Exercise name' })).toHaveValue('Cable Curl')
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  await user.click(proceed)
  expect(screen.getByText('Add an exercise to start entering sets.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
})
it('ignores a late plan response after switching again', async () => {
  let resolve!: (plan: TrainingPlan) => void
  const slow = new Promise<TrainingPlan>((yes) => {
    resolve = yes
  })
  vi.spyOn(api, 'plan')
    .mockResolvedValueOnce(plan)
    .mockReturnValueOnce(slow)
    .mockResolvedValue({
      ...plan,
      workoutType: 'LOWER_B',
      exercises: [{ name: 'Calf Raise', sets: 3 }],
    } as TrainingPlan)
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await screen.findByRole('textbox', { name: 'Exercise name' })
  const type = screen.getByRole('combobox', { name: 'Workout type' })
  await user.selectOptions(type, 'LOWER_A')
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  await user.selectOptions(type, 'LOWER_B')
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Exercise name' })).toHaveValue('Calf Raise'))
  resolve({ ...plan, workoutType: 'LOWER_A' })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled())
  expect(screen.getByRole('textbox', { name: 'Exercise name' })).toHaveValue('Calf Raise')
})

it('asks before an edited workout is left or cancelled, and not when nothing changed', async () => {
  vi.spyOn(api, 'plan').mockResolvedValue(plan)
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await user.click(await screen.findByRole('button', { name: 'Cancel edit' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await user.type(await screen.findByLabelText('Session notes'), 'Tired')
  await user.click(screen.getByRole('button', { name: 'Cancel edit' }))
  await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
  expect(screen.getByLabelText('Session notes')).toHaveValue('Tired')

  await user.click(screen.getByRole('link', { name: 'Back' }))
  await user.click(await screen.findByRole('button', { name: 'Leave' }))
  expect(await screen.findByText('History')).toBeInTheDocument()
})

it('corrects a finished workout, and sends sets nobody touched as they were', async () => {
  vi.spyOn(api, 'plan').mockResolvedValue(plan)
  const set = { id: 5, setNumber: 1, weightKg: 20, reps: 8, rir: null, warmup: false }
  // Records from other tools can count from 0.
  const finished = {
    ...workout,
    status: 'COMPLETED',
    durationMinutes: 60,
    exercises: [{ id: 3, exerciseName: 'Cable Curl', orderIndex: 0, sets: [set] }],
  } as Workout
  const correct = vi.spyOn(api, 'correctWorkout').mockResolvedValue(finished)
  const update = vi.spyOn(api, 'updateWorkout')
  const user = setup(finished)
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await user.type(await screen.findByLabelText('Session notes'), 'Tired')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(correct).toHaveBeenCalled())
  expect(correct).toHaveBeenCalledWith(
    '1',
    expect.objectContaining({ notes: 'Tired', durationMinutes: 60, exercises: finished.exercises }),
    finished,
  )
  expect(update).not.toHaveBeenCalled()
  expect(await screen.findByRole('button', { name: 'Edit workout' })).toBeVisible()
})

it('deletes a workout only after asking, also with unsaved edits, and goes to the history', async () => {
  vi.spyOn(api, 'plan').mockResolvedValue(plan)
  const remove = vi.spyOn(api, 'deleteWorkout').mockResolvedValue()
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Edit workout' }))
  await user.type(await screen.findByLabelText('Session notes'), 'Tired')
  await user.click(screen.getByRole('button', { name: 'Delete workout' }))
  expect(await screen.findByRole('dialog')).toHaveAccessibleDescription(/Upper B.*Dec 12.*photo.*cannot be undone/)
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(remove).not.toHaveBeenCalled()

  await user.click(await screen.findByRole('button', { name: 'Delete workout' }))
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: 'Delete workout' }))
  expect(await screen.findByText('History')).toBeVisible()
  expect(remove).toHaveBeenCalledExactlyOnceWith(workout)
})

const exercise = (id: number, exerciseName: string, sets: [number, number, number | null, boolean?][]) => ({
  id,
  exerciseName,
  orderIndex: id,
  sets: sets.map(([weightKg, reps, rir, warmup = false], index) => ({
    id: id * 10 + index,
    setNumber: index + 1,
    weightKg,
    reps,
    rir,
    warmup,
  })),
})

it.each([true, false])('shows every set, and the totals of the last workouts up to it (phone: %s)', async (narrow) => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: narrow && media.includes('max-width'),
    addEventListener() {},
    removeEventListener() {},
  }))
  const finished = {
    ...workout,
    status: 'COMPLETED',
    createdAt: '',
    sets: 3,
    volumeKg: 2960,
    newRecords: 1,
    durationMinutes: null,
    exercises: [
      exercise(1, 'Leg Press', [
        [20, 10, null, true],
        [175, 12, 2],
      ]),
      exercise(2, 'Plank', [[0, 1, null]]),
    ],
  } as unknown as Workout
  const other = (id: number, date: string) => ({ ...finished, id, date, workoutType: `Day ${id}` }) as Workout
  setup(finished, [
    finished,
    ...[2, 3, 4, 5, 6].map((id) => other(id, `2026-12-0${id}`)),
    // Later, so it is not part of what this day shows.
    other(7, '2026-12-20'),
  ])
  expect(document.querySelector('.workout-totals')).toHaveTextContent(/2,960.*3.*2.*1/)
  expect(screen.getByText('Warm-up')).toBeVisible()
  expect(screen.getByText('2 RIR')).toBeVisible()
  expect(screen.getByText(narrow ? '175 × 12' : '175 kg × 12')).toBeVisible()
  expect(screen.getByText(narrow ? '2,300 kg' : '2,300')).toBeVisible()
  expect(screen.queryAllByRole('table')).toHaveLength(narrow ? 0 : 1)
  const bars = within(screen.getByRole('region', { name: 'Kg lifted' })).getAllByRole('listitem')
  expect(bars.map((bar) => bar.querySelector('strong')!.textContent)).toEqual([
    'Day 3',
    'Day 4',
    'Day 5',
    'Day 6',
    'Upper B',
  ])
  expect(bars.at(-1)).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('button', { name: 'Add time' })).toBeVisible()
  expect(screen.queryByText(/Up next/)).toBeNull()
  vi.unstubAllGlobals()
})
