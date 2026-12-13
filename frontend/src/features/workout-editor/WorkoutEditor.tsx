import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Moon, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import type { TrainingPlan, Workout, WorkoutInput, WorkoutStatus } from '../../api/contracts'
import { statusOptions } from '../workout-status'
import { workoutTypeOptions } from '../workout-types'
import { queries } from '../../api/queries'
import { Empty, ErrorState } from '../../components/shared'
import { Button, Field, Input, SelectField } from '../../components/ui'
import { recordDate } from '../../utils/format'
import { useSave } from '../../utils/useSave'
import { hasValues, initialExercises, newExercise, validateSet, workoutPayload } from './draft'
import type { DraftExercise } from './draft'
import { SetEditor } from './SetEditor'

function setProgress(exercise: DraftExercise) {
  const entered = exercise.sets.filter(set => hasValues(set) && Object.keys(validateSet(set)).length === 0).length
  const target = exercise.prescription?.sets ?? exercise.sets.length
  return `${entered} / ${target} sets entered`
}

export function WorkoutEditor({ date, plan, workout, typeOverride, onCancel }: {
  date: string; plan: TrainingPlan | null; workout?: Workout; typeOverride?: string; onCancel?: () => void
}) {
  const [workoutDate, setWorkoutDate] = useState(date)
  const [type, setType] = useState(workout?.workoutType ?? typeOverride ?? plan?.workoutType ?? '')
  const previousType = useRef(type.trim().toUpperCase() === 'REST' ? '' : type)
  const [status, setStatus] = useState<WorkoutStatus>(workout?.status ?? 'COMPLETED')
  const [notes, setNotes] = useState(workout?.notes ?? '')
  const [exercises, setExercises] = useState(() => initialExercises(plan, workout))
  const [activeKey, setActiveKey] = useState(exercises[0]?.key)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const rest = type.trim().toUpperCase() === 'REST'
  const history = useQuery({ ...queries.workouts(), enabled: !rest && exercises.length > 0 })
  const exercise = exercises.find(item => item.key === activeKey)
  const saved = useSave({
    save: (body: WorkoutInput) => workout ? api.updateWorkout(String(workout.id), body) : api.createWorkout(body),
    success: result => result.workoutType === 'REST' ? 'Rest day saved.' : 'Workout saved.',
    onCommitted: result => {
      cache.setQueryData(queries.workout(String(result.id)).queryKey, result)
      void cache.invalidateQueries({ queryKey: ['workouts'] })
      void cache.invalidateQueries({ queryKey: ['dashboard'] })
      void cache.invalidateQueries({ queryKey: ['weekly'] })
    },
    onSaved: result => {
      if (workout) onCancel?.()
      else void navigate(`/workouts/${result.id}`)
    },
  })

  function updateExercise(updated: DraftExercise) {
    setExercises(current => current.map(item => item.key === updated.key ? updated : item))
    if (saved.isError) saved.clear()
    if (Object.keys(errors).length) {
      setErrors(workoutPayload({ date: workoutDate, type, status, notes,
        exercises: exercises.map(item => item.key === updated.key ? updated : item) }).errors)
    }
  }

  function addExercise() {
    const added = newExercise()
    setExercises(current => [...current, added])
    setActiveKey(added.key)
    if (saved.isError) saved.clear()
    requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('.exercise-header input')?.focus())
  }

  function removeExercise() {
    const remaining = exercises.filter(item => item.key !== activeKey)
    setExercises(remaining)
    setActiveKey(remaining[0]?.key)
    if (saved.isError) saved.clear()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { body, errors: problems } = workoutPayload({ date: workoutDate, type, status, notes, exercises })
    setErrors(problems)
    if (Object.keys(problems).length) {
      if (!problems.type && !problems.date && !problems.notes) {
        const invalid = exercises.find(item => problems[`name-${item.key}`] || item.sets.some(set =>
          problems[`load-${set.key}`] || problems[`reps-${set.key}`] || problems[`rir-${set.key}`]))
        if (invalid) setActiveKey(invalid.key)
      }
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    saved.submit(body)
  }

  return <form className="workout-editor" ref={form} noValidate onSubmit={submit} aria-busy={saved.isPending}>
    <fieldset disabled={saved.isPending}>
      <section className="panel workout-settings">
        <div className="workout-settings-fields">
          {workout && <Field label="Date" error={errors.date}>{props =>
            <Input {...props} type="date" value={workoutDate} onChange={event => {
              setWorkoutDate(event.target.value)
              setErrors(current => ({ ...current, date: '' }))
              if (saved.isError) saved.clear()
            }} />}
          </Field>}
          <Field label="Workout type" error={errors.type}>{props =>
            <select {...props} className="control" value={type} onChange={event => {
              setType(event.target.value)
              setErrors(current => ({ ...current, type: '' }))
              if (saved.isError) saved.clear()
            }}>
              <option value="" disabled>Select workout type</option>
              {workoutTypeOptions([type]).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>}
          </Field>
          {!workout && <Field label="Status">{props => <SelectField {...props} options={statusOptions} value={status}
            disabled={saved.isPending} onChange={value => { setStatus(value as WorkoutStatus); if (saved.isError) saved.clear() }} />}</Field>}
        </div>
      </section>
      {rest ? <section className="panel"><Empty message={`Rest day on ${recordDate(workoutDate || date)}. No exercises or sets are saved.`} /></section> :
        <div className="workout-panes">
          <section className="panel exercise-list">
            <h2>Exercises</h2>
            {exercises.length > 0 && <div className="mobile-exercises">
              <Field label="Active exercise">{props => <select {...props} className="control" value={activeKey}
                onChange={event => setActiveKey(Number(event.target.value))}>
                {exercises.map((item, index) => <option key={item.key} value={item.key}>
                  {item.name.trim() || `Exercise ${index + 1}`}
                </option>)}
              </select>}</Field>
              {exercise && <p className="small muted">{setProgress(exercise)}</p>}
            </div>}
            {exercises.length > 0 && <ul className="desktop-exercises">
              {exercises.map((item, index) => {
                return <li key={item.key}><button type="button" aria-pressed={item.key === activeKey} onClick={() => setActiveKey(item.key)}>
                  <span><strong>{item.name.trim() || `Exercise ${index + 1}`}</strong>
                    <span className="small muted">{setProgress(item)}</span></span><ChevronRight size={16} aria-hidden="true" />
                </button></li>
              })}
            </ul>}
            <Button onClick={addExercise}><Plus size={16} />Add exercise</Button>
          </section>
          {exercise ? <div className="exercise-workspace">
            {history.isError && <ErrorState error={history.error} retry={() => void history.refetch()} />}
            <SetEditor key={exercise.key} exercise={exercise} errors={errors} history={history.data}
              date={workoutDate} excludeId={workout?.id} update={updateExercise} remove={removeExercise} />
          </div> : <section className="panel"><Empty message="Add an exercise to start entering sets." /></section>}
        </div>}
      <section className="panel">
        <Field label="Session notes" hint="Optional" error={errors.notes}>{props =>
          <textarea {...props} className="control" rows={2} value={notes} onChange={event => {
            setNotes(event.target.value)
            setErrors(current => ({ ...current, notes: '' }))
            if (saved.isError) saved.clear()
          }} />}
        </Field>
      </section>
      {saved.isError && <ErrorState error={saved.error} retry={saved.retry} />}
      <div className="workout-actions">
        {workout ? <Button onClick={onCancel}>Cancel edit</Button> :
          <Button aria-pressed={rest} onClick={() => {
            if (!rest) previousType.current = type
            setType(rest ? previousType.current : 'REST')
            setErrors({})
            if (saved.isError) saved.clear()
          }}><Moon size={16} />Rest day</Button>}
        <Button variant="primary" type="submit">{saved.isPending ? 'Saving…' : workout ? 'Save changes' : rest ? 'Save rest day' : 'Save workout'}</Button>
      </div>
    </fieldset>
  </form>
}
