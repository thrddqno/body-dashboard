import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, Minus, Plus, Trash2 } from 'lucide-react'
import type { FormEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, isApp } from '../../api/client'
import type { Workout } from '../../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../../api/queries'
import { ErrorState, Loading } from '../../components/shared'
import { Button, Field, Input } from '../../components/ui'
import { useSave } from '../../hooks/useSave'
import { formatValue, fullDate, shortDate, workoutType } from '../../utils/format'
import { validateSet } from '../workout-editor/draft'
import { workoutLogUrl } from '../workouts/links'
import { ExerciseFigure } from '../phone/ExerciseFigure'
import { isRest } from '../workouts/rest'
import { workoutTypeOptions } from '../workouts/types'
import type { Entry, LoggedSet, LoggerExercise, WorkoutDraft } from './draft'
import { applyPlan, loggedSets, nextEntry, startDraft, targetSets, toWorkout } from './draft'
import { draftQuery, saveDraft } from './draftStorage'

const setText = (set: LoggedSet) => `${formatValue(set.weightKg)} × ${set.reps}`
const toText = (value: number | null) => (value == null ? '' : String(value))

function guidance({ plan }: LoggerExercise) {
  if (!plan) return ''
  const sets = plan.setPrescription ?? (plan.sets == null ? null : `${plan.sets} ${plan.sets === 1 ? 'set' : 'sets'}`)
  return [
    sets,
    plan.reps && `${plan.reps} reps`,
    plan.rir && `${plan.rir} in reserve`,
    plan.rest && `${plan.rest} rest`,
  ]
    .filter(Boolean)
    .join(', ')
}

function Stepper({
  label,
  unit,
  value,
  step,
  min,
  error,
  onChange,
}: {
  label: string
  unit: string
  value: string
  step: number
  min: number
  error?: string
  onChange: (value: string) => void
}) {
  const move = (by: number) => onChange(String(Math.max(min, Math.round((Number(value || 0) + by) * 100) / 100)))
  return (
    <div className="stepper">
      <button type="button" aria-label={`Less ${label}`} onClick={() => move(-step)}>
        <Minus size={22} aria-hidden="true" />
      </button>
      <label>
        <input
          aria-label={label}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${label}-error` : undefined}
          inputMode={step % 1 ? 'decimal' : 'numeric'}
          value={value}
          placeholder="–"
          style={{ width: `${Math.max(1.5, value.length + 0.5)}ch` }}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="muted">{unit}</span>
      </label>
      <button type="button" aria-label={`More ${label}`} onClick={() => move(step)}>
        <Plus size={22} aria-hidden="true" />
      </button>
      {error && (
        <p role="alert" className="field-error" id={`${label}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

function ExerciseLogger({
  exercise,
  date,
  excludeId,
  change,
  next,
}: {
  exercise: LoggerExercise
  date: string
  excludeId?: Workout['id']
  change: (sets: LoggedSet[]) => void
  next: { label: string; go: () => void }
}) {
  const last = useQuery(queries.lastExercise(exercise.name, date, excludeId))
  // A set tapped to correct it, or the next one.
  const [selected, setSelected] = useState<number | null>(null)
  const [extra, setExtra] = useState(false)
  const [edited, setEdited] = useState<(Entry & { weight: string; count: string }) | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const { sets } = exercise
  const target = targetSets(exercise)
  const index = selected ?? sets.length
  const finished = selected == null && target > 0 && sets.length >= target && !extra
  const start: Entry = sets[index] ?? nextEntry(exercise, last.data)
  const entry = edited ?? { ...start, weight: toText(start.weightKg), count: toText(start.reps) }
  const edit = (values: Partial<typeof entry>) => {
    setEdited({ ...entry, ...values })
    setErrors({})
  }
  const leave = () => {
    setSelected(null)
    setExtra(false)
    setEdited(null)
    setErrors({})
  }

  function log() {
    const problems = validateSet({ key: 0, load: entry.weight, reps: entry.count, rir: '', warmup: entry.warmup })
    setErrors(problems)
    if (Object.keys(problems).length) return
    const set = {
      weightKg: Number(entry.weight),
      reps: Number(entry.count),
      rir: entry.rir,
      warmup: entry.warmup,
    }
    change([...sets.slice(0, index), set, ...sets.slice(index + 1)])
    leave()
  }

  const chips = Math.max(target, sets.length, index + (finished ? 0 : 1))
  return (
    <>
      <header className="exercise-heading">
        <ExerciseFigure name={exercise.name} moving />
        <h1>{exercise.name}</h1>
        <div className="muted exercise-guidance">
          {guidance(exercise) && <p>Plan: {guidance(exercise)}</p>}
          {last.data && (
            <p>
              Last time, {shortDate(last.data.date)}: {last.data.sets.map(setText).join(', ')}
            </p>
          )}
          {exercise.targets.length > 0 && <p>Goal: {exercise.targets.map(setText).join(', ')}</p>}
          {exercise.plan?.notes && <p>{exercise.plan.notes}</p>}
        </div>
      </header>
      <ol className="set-chips" aria-label="Sets">
        {Array.from({ length: chips }, (_, position) => {
          const set = sets[position]
          const current = position === index && !finished
          return (
            <li key={position} className={set ? 'set-done' : current ? 'set-now' : 'set-next'}>
              {set ? (
                <button
                  type="button"
                  aria-pressed={selected === position}
                  aria-label={`Change set ${position + 1}, ${setText(set)}`}
                  onClick={() => {
                    leave()
                    setSelected(selected === position ? null : position)
                  }}
                >
                  <span className="mark">
                    <Check size={18} aria-hidden="true" />
                  </span>
                  {setText(set)}
                </button>
              ) : (
                <>
                  <span className="mark">{position + 1}</span>
                  {current ? 'Now' : 'Next'}
                </>
              )}
            </li>
          )
        })}
      </ol>
      {finished ? (
        <div className="set-actions-phone">
          <Button variant="primary" className="log-set" onClick={next.go}>
            {next.label}
          </Button>
          <Button onClick={() => setExtra(true)}>Log another set</Button>
        </div>
      ) : (
        <form
          className="set-entry"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            log()
          }}
        >
          <div className="steppers">
            <Stepper
              label="weight"
              unit="kg"
              value={entry.weight}
              step={2.5}
              min={0}
              error={errors.load}
              onChange={(weight) => edit({ weight })}
            />
            <Stepper
              label="reps"
              unit="reps"
              value={entry.count}
              step={1}
              min={1}
              error={errors.reps}
              onChange={(count) => edit({ count })}
            />
          </div>
          <div className="reserve-heading">
            <span className="muted" id="reserve-label">
              Reps left in reserve
            </span>
            <button
              type="button"
              className="warmup-toggle"
              aria-pressed={entry.warmup}
              onClick={() => edit({ warmup: !entry.warmup })}
            >
              Warm-up
            </button>
          </div>
          <div className="reserve" role="group" aria-labelledby="reserve-label">
            {[0, 1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={entry.rir === value}
                onClick={() => edit({ rir: entry.rir === value ? null : value })}
              >
                {value}
              </button>
            ))}
          </div>
          <Button type="submit" variant="primary" className="log-set" disabled={last.isPending}>
            {selected == null ? `Log set ${index + 1}` : `Save set ${index + 1}`}
          </Button>
          {selected != null && (
            <div className="set-edit-actions">
              <Button
                variant="ghost"
                onClick={() => {
                  change(sets.filter((_, position) => position !== index))
                  leave()
                }}
              >
                <Trash2 size={18} aria-hidden="true" />
                Remove set
              </Button>
              <Button variant="ghost" onClick={leave}>
                Cancel
              </Button>
            </div>
          )}
        </form>
      )}
    </>
  )
}

function Overview({
  draft,
  change,
  open,
  back,
}: {
  draft: WorkoutDraft
  change: (draft: WorkoutDraft) => Promise<void>
  open: (index: number) => void
  back: () => void
}) {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')
  const [discarding, setDiscarding] = useState(false)
  const count = loggedSets(draft)
  const plan = useMutation({
    mutationFn: (type: string) => cache.fetchQuery(queries.plan(draft.date, type)),
    onSuccess: (found, type) => {
      // A type without a plan of its own can answer with another type's.
      const exercises = applyPlan(draft.exercises, found?.workoutType === type ? found : null)
      void change({ ...draft, type, exercises, current: 0 })
    },
  })

  const save = useSave({
    save: async (finished: WorkoutDraft) => {
      const body = toWorkout(finished)
      const planned = finished.workout
      if (planned) {
        const id = String(planned.id)
        try {
          await api.updateWorkout(id, body, planned)
          return await api.updateStatus(id, 'COMPLETED')
        } catch (error) {
          // Finished or removed elsewhere in the meantime. These sets were still done, so they get their own record.
          if (!(error instanceof ApiError) || ![404, 409].includes(error.status)) throw error
        }
      }
      return api.createWorkout({ ...body, clientId: finished.id })
    },
    success: isApp ? undefined : 'Workout saved.',
    onCommitted: (result) => {
      cache.setQueryData(queries.workout(String(result.id)).queryKey, result)
      invalidateRecordViews(cache, queryKeys.workouts)
    },
    onSaved: (result) => {
      void change({ ...draft, exercises: [], notes: '' }).then(() =>
        navigate(`/workouts/${result.id}${isApp ? '?done' : ''}`, { replace: true }),
      )
    },
  })

  function add(event: FormEvent) {
    event.preventDefault()
    const added = name.trim()
    if (!added || added.length > 255) {
      setNameError(added ? 'Use 255 characters or fewer.' : 'Enter an exercise name.')
      return
    }
    const exercises = [...draft.exercises, { name: added, plan: null, targets: [], sets: [] }]
    void change({ ...draft, exercises, current: exercises.length - 1 })
    back()
  }

  return (
    <div className="phone-page workout-overview">
      <header className="logger-bar">
        {draft.exercises.length > 0 ? (
          <Button variant="ghost" onClick={back}>
            <ChevronLeft size={20} aria-hidden="true" />
            Back to sets
          </Button>
        ) : (
          <Button asChild variant="ghost">
            <Link to="/" replace>
              <ChevronLeft size={20} aria-hidden="true" />
              Today
            </Link>
          </Button>
        )}
      </header>
      <h1>{draft.type ? workoutType(draft.type) : 'Log workout'}</h1>
      <p className="muted">
        {fullDate(draft.date)}. {count} {count === 1 ? 'set' : 'sets'} logged.
      </p>
      <Field label="Workout type">
        {(props) => (
          <select
            {...props}
            className="control"
            value={draft.type}
            disabled={plan.isPending || save.isPending}
            onChange={(event) => plan.mutate(event.target.value)}
          >
            <option value="" disabled>
              Choose a workout
            </option>
            {workoutTypeOptions([draft.type])
              .filter((option) => !isRest(option.value))
              .map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
          </select>
        )}
      </Field>
      {plan.isPending && <Loading compact label="Loading planned exercises" />}
      {plan.isError && <ErrorState error={plan.error} retry={() => plan.mutate(plan.variables)} />}
      {draft.exercises.length > 0 && (
        <ul className="phone-list" aria-label="Exercises">
          {draft.exercises.map((exercise, index) => (
            <li key={`${exercise.name}-${index}`}>
              <button type="button" className="phone-row" onClick={() => open(index)}>
                <span className={`row-icon ${exercise.sets.length ? 'row-done' : ''}`}>
                  {exercise.sets.length ? <Check size={20} aria-hidden="true" /> : index + 1}
                </span>
                <span className="row-text">
                  <strong>{exercise.name}</strong>
                  <span className="muted small">{exercise.sets.map(setText).join(', ') || 'No sets logged'}</span>
                </span>
                <ChevronRight size={20} className="row-end" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="add-exercise" noValidate onSubmit={add}>
        <Field label="Add an exercise" error={nameError}>
          {(props) => (
            <Input
              {...props}
              autoComplete="off"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setNameError('')
              }}
            />
          )}
        </Field>
        <Button type="submit" className="icon-button" aria-label="Add exercise">
          <Plus size={20} aria-hidden="true" />
        </Button>
      </form>
      <Field label="Notes" hint="Optional">
        {(props) => (
          <textarea
            {...props}
            className="control"
            rows={2}
            maxLength={4000}
            value={draft.notes}
            onChange={(event) => void change({ ...draft, notes: event.target.value })}
          />
        )}
      </Field>
      {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      <Button
        variant="primary"
        className="log-set"
        disabled={!count || !draft.type || save.isPending}
        onClick={() => save.submit(draft)}
      >
        {save.isPending ? 'Saving…' : 'Save workout'}
      </Button>
      {(!count || !draft.type) && (
        <p className="muted small">
          {count ? 'Choose a workout type to save.' : 'Log at least one set to save this workout.'}
        </p>
      )}
      {discarding ? (
        <div className="discard" role="group" aria-label="Discard workout">
          <p>
            Discard {count} logged {count === 1 ? 'set' : 'sets'}? This can’t be undone.
          </p>
          <Button onClick={() => setDiscarding(false)}>Keep</Button>
          <Button
            className="button-danger"
            onClick={() =>
              void change({ ...draft, exercises: [], notes: '' }).then(() => navigate('/', { replace: true }))
            }
          >
            Discard
          </Button>
        </div>
      ) : (
        <div className="overview-links">
          {count > 0 && (
            <Button variant="ghost" onClick={() => setDiscarding(true)}>
              Discard workout
            </Button>
          )}
          {!count && (
            <Button asChild variant="ghost">
              <Link replace to={`${workoutLogUrl(draft.date)}&form`}>
                Log a rest day or missed workout
              </Link>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

const live = () => import('../../local/live')

function Logger({ initial }: { initial: WorkoutDraft }) {
  const cache = useQueryClient()
  const [draft, setDraft] = useState(initial)
  const latest = useRef(draft)
  const [search, setSearch] = useSearchParams()
  const finishing = search.has('finish')
  const [atEnd, setAtEnd] = useState(!initial.exercises.length)
  // Stop on the card opens this screen at its last step, also when it is already open.
  const overview = atEnd || finishing
  const [saved, setSaved] = useState<'idle' | 'saved' | 'failed'>('idle')

  async function change(next: WorkoutDraft) {
    setDraft(next)
    // Opening a workout and leaving again should not count as one in progress.
    const kept = loggedSets(next) || next.notes.trim() ? next : null
    try {
      await saveDraft(kept)
      cache.setQueryData(draftQuery.queryKey, kept)
      setSaved('saved')
    } catch {
      setSaved('failed')
    }
  }
  // The card follows every set, and stays after leaving only when something was logged.
  useEffect(() => {
    latest.current = draft
    if (isApp) void live().then(({ showLive }) => showLive(draft))
  }, [draft])
  useEffect(() => {
    if (!isApp) return
    void live().then(({ overLock }) => overLock(true))
    return () => {
      void live().then(({ overLock, hideLive }) => {
        void overLock(false)
        if (!loggedSets(latest.current)) void hideLive()
      })
    }
  }, [])
  const showSets = () => {
    setAtEnd(false)
    if (finishing)
      setSearch(
        (params) => {
          params.delete('finish')
          return params
        },
        { replace: true },
      )
    window.scrollTo(0, 0)
  }
  // Saved too, so the card and a restart open the same exercise.
  const open = (current: number) => {
    void change({ ...draft, current })
    showSets()
  }
  const failure = saved === 'failed' && (
    <div className="error-state" role="alert">
      <span>This was not saved on the phone. Keep the app open and try again.</span>
      <Button onClick={() => void change(draft)}>Try again</Button>
    </div>
  )
  const exercise = draft.exercises[draft.current]
  if (overview || !exercise)
    return (
      <>
        {failure}
        <Overview draft={draft} change={change} open={open} back={showSets} />
      </>
    )
  const { current, exercises } = draft
  const before = exercises[current - 1]
  const after = exercises[current + 1]
  const finish = () => {
    setAtEnd(true)
    window.scrollTo(0, 0)
  }
  return (
    <div className="phone-page set-logger">
      <header className="logger-bar">
        <Button variant="ghost" onClick={finish}>
          {draft.type ? workoutType(draft.type) : 'Workout'}, exercise {current + 1} of {exercises.length}
        </Button>
        <Button variant="ghost" className="finish" onClick={finish}>
          Finish
        </Button>
      </header>
      <ExerciseLogger
        key={current}
        exercise={exercise}
        date={draft.date}
        excludeId={draft.workout?.id}
        change={(sets) =>
          void change({
            ...draft,
            exercises: exercises.map((item, index) => (index === current ? { ...item, sets } : item)),
          })
        }
        next={after ? { label: `Next: ${after.name}`, go: () => open(current + 1) } : { label: 'Finish', go: finish }}
      />
      {failure || (
        <p className="muted small save-note" aria-live="polite">
          {saved === 'saved' ? 'Saved on this phone' : 'Every set is saved on this phone'}
        </p>
      )}
      <nav className="exercise-nav" aria-label="Exercises">
        {before && (
          <Button variant="ghost" onClick={() => open(current - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
            <span>{before.name}</span>
          </Button>
        )}
        {after && (
          <Button variant="ghost" className="exercise-after" onClick={() => open(current + 1)}>
            <span>{after.name}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </Button>
        )}
      </nav>
    </div>
  )
}

/** Starts a workout from its plan, or continues the one in progress. */
export function WorkoutLogger({ date, type }: { date: string; type?: string }) {
  const [search] = useSearchParams()
  const id = search.get('id') ?? ''
  // Read once: from here on, this screen owns the draft.
  const draft = useQuery({ ...draftQuery, staleTime: Infinity })
  const fresh = draft.isSuccess && !draft.data
  const plan = useQuery({ ...queries.plan(date, type), enabled: fresh })
  const planned = useQuery({ ...queries.workout(id), enabled: fresh && id !== '' })
  const [initial, setInitial] = useState<WorkoutDraft | null>(null)

  if (initial) return <Logger initial={initial} />
  if (draft.data?.date === date) {
    setInitial(draft.data)
    return null
  }
  if (draft.data) {
    const other = draft.data
    const count = loggedSets(other)
    return (
      <div className="phone-page">
        <h1>Unfinished workout</h1>
        <p className="muted">
          {workoutType(other.type || 'Workout')} on {fullDate(other.date)} has {count} logged{' '}
          {count === 1 ? 'set' : 'sets'} and was not finished. Finish or discard it first.
        </p>
        <Button asChild variant="primary" className="log-set">
          <Link to={workoutLogUrl(other.date)} replace>
            Open it
          </Link>
        </Button>
      </div>
    )
  }
  const failed = [draft, plan, planned].find((query) => query.isError)
  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  if (draft.isPending || plan.isPending || (id && planned.isPending)) return <Loading label="Loading workout" />
  const workout = planned.data?.status === 'PLANNED' ? planned.data : null
  const chosen = workout?.workoutType ?? plan.data?.workoutType ?? type ?? ''
  const started = startDraft(date, isRest(chosen) ? '' : chosen, plan.data ?? null, workout)
  setInitial(started)
  return null
}
