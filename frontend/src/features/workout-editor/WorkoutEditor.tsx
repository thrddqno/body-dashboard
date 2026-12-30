import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Moon, Plus } from 'lucide-react'
import type { FormEvent } from 'react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import type { TrainingPlan, Workout, WorkoutInput, WorkoutStatus } from '../../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../../api/queries'
import { DeleteRecord } from '../../components/DeleteRecord'
import { workoutDeletionWarning } from '../../components/deletion'
import { Empty, ErrorState, Loading } from '../../components/shared'
import { Button, Field, Input, SelectField } from '../../components/ui'
import { usePlanSuggestions } from '../../hooks/usePlanSuggestions'
import { useSave } from '../../hooks/useSave'
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges'
import { recordDate, workoutType } from '../../utils/format'
import { ExercisePicker } from '../exercises/ExercisePicker'
import { workoutFacts } from '../workouts/facts'
import { isRest } from '../workouts/rest'
import { statusOptions } from '../workouts/status'
import { useWorkoutTypes } from '../workouts/types'
import type { DraftExercise } from './draft'
import { hasValues, initialExercises, newExercise, switchPlanExercises, validateSet, workoutPayload } from './draft'
import { SetEditor } from './SetEditor'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function setProgress(exercise: DraftExercise) {
  const entered = exercise.sets.filter((set) => hasValues(set) && Object.keys(validateSet(set)).length === 0).length
  const target = exercise.prescription?.sets ?? exercise.sets.length
  return `${entered} / ${target} sets entered`
}

export function WorkoutEditor({
  date,
  plan,
  workout,
  typeOverride,
  onCancel,
}: {
  date: string
  plan: TrainingPlan | null
  workout?: Workout
  typeOverride?: string
  onCancel?: () => void
}) {
  const [started] = useState(workout)
  const [workoutDate, setWorkoutDate] = useState(date)
  const [type, setType] = useState(workout?.workoutType ?? typeOverride ?? plan?.workoutType ?? '')
  const previousType = useRef(isRest(type) ? '' : type)
  const [status, setStatus] = useState<WorkoutStatus>(workout?.status ?? 'COMPLETED')
  const [notes, setNotes] = useState(workout?.notes ?? '')
  const [exercises, setExercises] = useState(() => initialExercises(plan, workout))
  const [selectedKey, setSelectedKey] = useState(exercises[0]?.key)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const rest = isRest(type)
  const types = useWorkoutTypes([type])
  const [picking, setPicking] = useState(false)
  const exercise = exercises.find((item) => item.key === selectedKey) ?? exercises[0]
  const activeKey = exercise?.key
  const entered = workoutPayload({ date: workoutDate, type, status, notes, exercises }).body
  const [opened] = useState(entered)
  const unsaved = useUnsavedChanges(!same(entered, opened), 'What you entered for this workout will be lost.')
  const saved = useSave({
    save: (body: WorkoutInput) => {
      if (!workout || !started) return api.createWorkout(body)
      const values = {
        ...body,
        durationMinutes: workout.durationMinutes,
        // The form renumbers and trims. Sets nobody touched go back as they were, so they do not count as a change.
        exercises: same(body.exercises, opened.exercises) ? started.exercises : body.exercises,
      }
      const id = String(started.id)
      return started.status === 'COMPLETED'
        ? api.correctWorkout(id, values, started)
        : api.updateWorkout(id, values, started)
    },
    success: (result) => (isRest(result.workoutType) ? 'Rest day saved.' : 'Workout saved.'),
    onCommitted: (result) => {
      cache.setQueryData(queries.workout(String(result.id)).queryKey, result)
      invalidateRecordViews(cache, queryKeys.workouts)
    },
    onSaved: (result) => {
      unsaved.release()
      if (workout) onCancel?.()
      else void navigate(`/training/workouts/${result.id}`)
    },
  })

  function applyPlan(nextPlan: TrainingPlan | null) {
    setExercises((current) => switchPlanExercises(current, nextPlan))
    setErrors({})
  }

  const suggestions = usePlanSuggestions(workoutDate, applyPlan)
  const planStatus = suggestions.status
  const planError = suggestions.error

  async function changeType(nextType: string) {
    setType(nextType)
    setErrors({})
    if (saved.isError) saved.clear()
    await suggestions.load(nextType)
  }

  function updateExercise(updated: DraftExercise) {
    updated = { ...updated, edited: true }
    setExercises((current) => current.map((item) => (item.key === updated.key ? updated : item)))
    if (saved.isError) saved.clear()
    if (Object.keys(errors).length) {
      setErrors(
        workoutPayload({
          date: workoutDate,
          type,
          status,
          notes,
          exercises: exercises.map((item) => (item.key === updated.key ? updated : item)),
        }).errors,
      )
    }
  }

  function addExercises(names: string[]) {
    const added = names.map((name) => newExercise(name))
    setExercises((current) => [...current, ...added])
    setSelectedKey(added[0]?.key)
    if (saved.isError) saved.clear()
  }

  function removeExercise() {
    const remaining = exercises.filter((item) => item.key !== activeKey)
    setExercises(remaining)
    setSelectedKey(remaining[0]?.key)
    if (saved.isError) saved.clear()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (planStatus === 'loading' || planStatus === 'error') return
    const { body, errors: problems } = workoutPayload({ date: workoutDate, type, status, notes, exercises })
    setErrors(problems)
    if (Object.keys(problems).length) {
      if (!problems.type && !problems.date && !problems.notes) {
        const invalid = exercises.find(
          (item) =>
            problems[`name-${item.key}`] ||
            item.sets.some(
              (set) => problems[`load-${set.key}`] || problems[`reps-${set.key}`] || problems[`rir-${set.key}`],
            ),
        )
        if (invalid) setSelectedKey(invalid.key)
      }
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    saved.submit(body)
  }

  return (
    <form className="workout-editor" ref={form} noValidate onSubmit={submit} aria-busy={saved.isPending}>
      <fieldset disabled={saved.isPending}>
        <section className="panel workout-settings">
          <div className="workout-settings-fields">
            {workout && (
              <Field label="Date" error={errors.date}>
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    value={workoutDate}
                    onChange={(event) => {
                      setWorkoutDate(event.target.value)
                      setErrors((current) => ({ ...current, date: '' }))
                      if (saved.isError) saved.clear()
                    }}
                  />
                )}
              </Field>
            )}
            <Field label="Workout type" error={errors.type}>
              {(props) => (
                <select
                  {...props}
                  className="control"
                  value={type}
                  onChange={(event) => {
                    void changeType(event.target.value)
                  }}
                >
                  <option value="" disabled>
                    Select workout type
                  </option>
                  {types.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {!workout && (
              <Field label="Status">
                {(props) => (
                  <SelectField
                    {...props}
                    options={statusOptions}
                    value={status}
                    disabled={saved.isPending}
                    onChange={(value) => {
                      setStatus(value as WorkoutStatus)
                      if (saved.isError) saved.clear()
                    }}
                  />
                )}
              </Field>
            )}
          </div>
        </section>
        {planStatus === 'loading' && <Loading label="Loading planned exercises" />}
        {planStatus === 'error' && planError && (
          <section className="panel page-stack">
            <ErrorState error={planError} retry={() => void changeType(type)} />
            <Button
              onClick={() => {
                applyPlan(null)
                suggestions.dismiss()
              }}
            >
              Continue without suggestions
            </Button>
          </section>
        )}
        {planStatus === 'missing' && (
          <p className="muted" role="status">
            No plan suggestions available for this workout type.
          </p>
        )}
        {rest ? (
          <section className="panel">
            <Empty message={`Rest day on ${recordDate(workoutDate || date)}. No exercises or sets are saved.`} />
          </section>
        ) : (
          <div className="workout-panes">
            <section className="panel exercise-list">
              <h2>Exercises</h2>
              {exercises.length > 0 && (
                <div className="mobile-exercises">
                  <Field label="Active exercise">
                    {(props) => (
                      <select
                        {...props}
                        className="control"
                        value={exercise?.key}
                        onChange={(event) => setSelectedKey(Number(event.target.value))}
                      >
                        {exercises.map((item, index) => (
                          <option key={item.key} value={item.key}>
                            {item.name.trim() || `Exercise ${index + 1}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  {exercise && <p className="small muted">{setProgress(exercise)}</p>}
                </div>
              )}
              {exercises.length > 0 && (
                <ul className="desktop-exercises">
                  {exercises.map((item, index) => {
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          aria-pressed={item.key === activeKey}
                          onClick={() => setSelectedKey(item.key)}
                        >
                          <span>
                            <strong>{item.name.trim() || `Exercise ${index + 1}`}</strong>
                            <span className="small muted">{setProgress(item)}</span>
                          </span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              <Button onClick={() => setPicking(true)}>
                <Plus size={16} />
                Add exercise
              </Button>
              <ExercisePicker
                open={picking}
                close={() => setPicking(false)}
                taken={exercises.map((item) => item.name)}
                onAdd={addExercises}
              />
            </section>
            {exercise ? (
              <div className="exercise-workspace">
                <SetEditor
                  key={exercise.key}
                  exercise={exercise}
                  errors={errors}
                  date={workoutDate}
                  excludeId={workout?.id}
                  update={updateExercise}
                  remove={removeExercise}
                />
              </div>
            ) : (
              <section className="panel">
                <Empty message="Add an exercise to start entering sets." />
              </section>
            )}
          </div>
        )}
        <section className="panel">
          <Field label="Session notes" hint="Optional" error={errors.notes}>
            {(props) => (
              <textarea
                {...props}
                className="control"
                rows={2}
                value={notes}
                onChange={(event) => {
                  setNotes(event.target.value)
                  setErrors((current) => ({ ...current, notes: '' }))
                  if (saved.isError) saved.clear()
                }}
              />
            )}
          </Field>
        </section>
        {workout && (
          <DeleteRecord
            record="workout"
            text={`${[`${workoutType(workout.workoutType)}, ${recordDate(workout.date)}`, ...workoutFacts(workout)].join(' · ')}. ${workoutDeletionWarning}`}
            remove={() => api.deleteWorkout(workout)}
            onDeleted={async () => {
              unsaved.release()
              await navigate('/training/history', { replace: true })
              cache.setQueryData(queries.workout(String(workout.id)).queryKey, null)
              invalidateRecordViews(cache, queryKeys.workouts)
            }}
            onChanged={() => {
              invalidateRecordViews(cache, queryKeys.workouts)
              unsaved.release()
              onCancel?.()
            }}
          />
        )}
        {saved.isError && <ErrorState error={saved.error} retry={saved.retry} />}
        <div className="workout-actions">
          {workout ? (
            <Button onClick={() => unsaved.ask(() => onCancel?.())}>Cancel edit</Button>
          ) : (
            <Button
              aria-pressed={rest}
              onClick={() => {
                if (!rest) previousType.current = type
                void changeType(rest ? previousType.current : 'REST')
                setErrors({})
                if (saved.isError) saved.clear()
              }}
            >
              <Moon size={16} />
              Rest day
            </Button>
          )}
          <Button variant="primary" type="submit" disabled={planStatus === 'loading' || planStatus === 'error'}>
            {saved.isPending ? 'Saving…' : workout ? 'Save changes' : rest ? 'Save rest day' : 'Save workout'}
          </Button>
        </div>
      </fieldset>
      {unsaved.question}
    </form>
  )
}
