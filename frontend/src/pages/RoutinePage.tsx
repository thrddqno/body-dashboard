import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Copy, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import type { PlanExercise, Routine, RoutineInput, Schedule } from '../api/contracts'
import { invalidatePlans, queries } from '../api/queries'
import { ModalForm } from '../components/ModalForm'
import { ErrorState, Loading, NotFound, PageHeader } from '../components/shared'
import { Button, Field, Input } from '../components/ui'
import { exercisesQuery } from '../features/exercises/catalog'
import { ExerciseFigure } from '../features/exercises/ExerciseFigure'
import { ExercisePicker } from '../features/exercises/ExercisePicker'
import { MuscleMap } from '../features/exercises/MuscleMap'
import { plannedHeat, planText, startingPlan } from '../features/routines/prescription'
import { SetsAndReps } from '../features/routines/SetsAndReps'
import { nameKey } from '../features/workouts/rest'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { useSave } from '../hooks/useSave'
import { localDate, shiftDate, workoutType } from '../utils/format'

function nameError(name: string, id: string, routines: Routine[]) {
  const key = nameKey(name)
  if (!key) return 'Enter a name.'
  if (name.trim().length > 100) return 'Use 100 characters or fewer.'
  if (key === 'rest') return 'Rest is already used for days off.'
  if (routines.some((routine) => !routine.archived && routine.id !== id && nameKey(routine.name) === key))
    return 'You already have a routine with this name.'
}

const listed = new Intl.ListFormat('en', { type: 'conjunction' })

function Confirm(props: {
  open: boolean
  title: string
  text: string
  action: string
  close: () => void
  go: () => void
}) {
  const mobile = useMedia(mobileMedia)
  return (
    <ModalForm
      mobile={mobile}
      open={props.open}
      onOpenChange={(next) => !next && props.close()}
      title={props.title}
      description={props.text}
    >
      <div className="form-footer">
        <Button onClick={props.close}>Cancel</Button>
        <Button variant="primary" onClick={props.go}>
          {props.action}
        </Button>
      </div>
    </ModalForm>
  )
}

function RoutineForm({
  id,
  routine,
  start: initial,
  routines,
  schedule,
}: {
  id: string
  /** Missing for a new one. */
  routine?: Routine
  start: RoutineInput
  routines: Routine[]
  schedule: Schedule
}) {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const mobile = useMedia(mobileMedia)
  useQuery(exercisesQuery)
  const [start] = useState(initial)
  const [name, setName] = useState(start.name)
  const [exercises, setExercises] = useState(start.exercises)
  const [submitted, setSubmitted] = useState(false)
  const [picking, setPicking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const saved = useRef(false)
  const dirty = name !== start.name || exercises !== start.exercises
  const leaving = useBlocker(() => dirty && !saved.current)
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = useSave({
    save: (input: RoutineInput) => api.saveRoutine(id, input, routine),
    success: (result) => (result.archived ? 'Routine deleted.' : 'Routine saved.'),
    onCommitted: () => invalidatePlans(cache),
    onSaved: () => {
      saved.current = true
      void navigate('/routines', { replace: true })
    },
  })
  const error = submitted ? nameError(name, id, routines) : undefined
  const submit = () => {
    setSubmitted(true)
    if (nameError(name, id, routines)) return
    // Saving "Upper A" back as it was shown is not a new name.
    const kept = routine && name.trim() === workoutType(routine.name) ? routine.name : name.trim()
    save.submit({ name: kept, exercises, archived: false })
  }
  const add = async (names: string[]) => {
    const added = await Promise.all(
      names.map(async (item) => {
        const last = await cache.fetchQuery(queries.lastExercise(item, shiftDate(localDate(), 1))).catch(() => null)
        return startingPlan(item, last)
      }),
    )
    setExercises((current) => [...current, ...added])
  }
  const swap = (from: number, to: number) => {
    const next = [...exercises]
    ;[next[from], next[to]] = [next[to]!, next[from]!]
    setExercises(next)
    setEditing(to)
  }
  const days = Object.entries(schedule)
    .filter(([, value]) => value === id)
    .map(([day]) => workoutType(day))
  const exercise: PlanExercise | undefined = editing == null ? undefined : exercises[editing]
  return (
    <>
      <PageHeader
        back="/routines"
        context="Routines"
        title={routine ? 'Edit routine' : 'New routine'}
        description={days.length ? `On ${listed.format(days)}` : undefined}
        action={
          <Button variant="primary" type="submit" form="routine" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save routine'}
          </Button>
        }
      />
      <form
        id="routine"
        className="routine-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="routine-top">
          <Field label="Name" error={error}>
            {(props) => (
              <Input {...props} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
            )}
          </Field>
          <MuscleMap heat={plannedHeat(exercises)} />
        </div>
        <section className="routine-exercises" aria-label="Exercises">
          <h2>Exercises</h2>
          {exercises.length > 0 && (
            <ul className="phone-list">
              {exercises.map((item, index) => (
                <li key={`${item.name}-${index}`}>
                  <button type="button" className="phone-row" onClick={() => setEditing(index)}>
                    <ExerciseFigure name={item.name} />
                    <span className="row-text">
                      <strong>{item.name}</strong>
                      <span className="muted small">{planText(item)}</span>
                      {item.notes && <span className="muted small">{item.notes}</span>}
                    </span>
                    <ChevronRight size={20} className="row-end" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button onClick={() => setPicking(true)}>
            <Plus size={18} aria-hidden="true" />
            Add exercises
          </Button>
        </section>
        {save.isError && <ErrorState error={save.error} retry={save.retry} />}
        {routine && (
          <div className="quiet-actions">
            <Button
              onClick={() =>
                void navigate('/routines/new', {
                  state: {
                    name: `${workoutType(routine.name)} copy`,
                    exercises,
                    archived: false,
                  } satisfies RoutineInput,
                })
              }
            >
              <Copy size={18} aria-hidden="true" />
              Duplicate
            </Button>
            <Button onClick={() => setDeleting(true)}>
              <Trash2 size={18} aria-hidden="true" />
              Delete
            </Button>
          </div>
        )}
      </form>
      <ExercisePicker
        open={picking}
        close={() => setPicking(false)}
        taken={exercises.map((item) => item.name)}
        onAdd={(names) => void add(names)}
      />
      <ModalForm
        mobile={mobile}
        open={Boolean(exercise)}
        onOpenChange={(next) => !next && setEditing(null)}
        title={exercise?.name ?? ''}
      >
        {exercise && editing != null && (
          <SetsAndReps
            key={exercise.name}
            exercise={exercise}
            change={(changed) => setExercises(exercises.map((item, index) => (index === editing ? changed : item)))}
            move={{
              up: editing > 0 ? () => swap(editing, editing - 1) : undefined,
              down: editing < exercises.length - 1 ? () => swap(editing, editing + 1) : undefined,
            }}
            remove={() => {
              setExercises(exercises.filter((_, index) => index !== editing))
              setEditing(null)
            }}
            next={editing < exercises.length - 1 ? () => setEditing(editing + 1) : undefined}
            done={() => setEditing(null)}
          />
        )}
      </ModalForm>
      <Confirm
        open={deleting}
        title={`Delete ${workoutType(start.name)}?`}
        text={`${days.length ? `${listed.format(days)} will become ${days.length === 1 ? 'a rest day' : 'rest days'}. ` : ''}Your past workouts stay.`}
        action="Delete routine"
        close={() => setDeleting(false)}
        go={() => {
          setDeleting(false)
          save.submit({ ...routine!, archived: true })
        }}
      />
      <Confirm
        open={leaving.state === 'blocked'}
        title="Leave without saving?"
        text="Your changes to this routine will be lost."
        action="Leave"
        close={() => leaving.reset?.()}
        go={() => leaving.proceed?.()}
      />
    </>
  )
}

export function RoutinePage() {
  const { id = '' } = useParams()
  const location = useLocation() as { key: string; state: RoutineInput | null }
  const [created] = useState(() => crypto.randomUUID())
  const routines = useQuery(queries.routines())
  const schedule = useQuery(queries.schedule())
  const failed = [routines, schedule].find((query) => query.isError)
  // Read once, so a sync in the background does not replace what is being edited.
  const [opened, setOpened] = useState<{ key: string; routine?: Routine } | null>(null)
  const isNew = id === 'new'
  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  if (!routines.data || !schedule.data) return <Loading label="Loading routine" />
  if (opened?.key !== id) {
    setOpened({ key: id, routine: routines.data.find((routine) => routine.id === id && !routine.archived) })
    return null
  }
  const { routine } = opened
  if (!routine && !isNew) return <NotFound title="Routine not found" message="It may have been deleted." />
  const start = routine
    ? { name: workoutType(routine.name), exercises: routine.exercises, archived: false }
    : (location.state ?? { name: '', exercises: [], archived: false })
  return (
    <RoutineForm
      key={id}
      id={isNew ? created : id}
      routine={routine}
      start={start}
      routines={routines.data}
      schedule={schedule.data}
    />
  )
}
