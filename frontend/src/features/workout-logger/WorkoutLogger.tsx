import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, isApp } from '../../api/client'
import type { Workout } from '../../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../../api/queries'
import { ErrorState, Loading } from '../../components/shared'
import { Stepper } from '../../components/Stepper'
import { Button, Field, Input } from '../../components/ui'
import { useSave } from '../../hooks/useSave'
import { formatValue, fullDate, localDate, shortDate, workoutType } from '../../utils/format'
import { numberError, numberFrom } from '../../utils/validation'
import { validateSet } from '../workout-editor/draft'
import { workoutLogUrl } from '../workouts/links'
import { ExerciseFigure } from '../exercises/ExerciseFigure'
import { ExercisePicker } from '../exercises/ExercisePicker'
import { isRest, nameKey } from '../workouts/rest'
import { useWorkoutTypes } from '../workouts/types'
import type { Entry, LoggedSet, LoggerExercise, WorkoutDraft } from './draft'
import {
  applyPlan,
  forgotten,
  loggedSets,
  maxMinutes,
  minutesSince,
  nextEntry,
  startDraft,
  targetSets,
  toWorkout,
} from './draft'
import { draftQuery, saveDraft } from './draftStorage'
import { Elapsed } from './Elapsed'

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

/** Leaves the workout running. */
const Minimize = () => (
  <Button asChild variant="ghost" aria-label="Minimize workout">
    <Link to="/" replace>
      <ChevronDown size={22} aria-hidden="true" />
    </Link>
  </Button>
)

/** The workout before it starts, and its last step once it has. */
function Overview({
  draft,
  started,
  start,
  end,
  change,
  open,
  back,
}: {
  draft: WorkoutDraft
  started: boolean
  start: () => void
  /** Clears the workout in progress. False when the phone could not. */
  end: () => Promise<boolean>
  change: (draft: WorkoutDraft) => Promise<void>
  open: (index: number) => void
  back: () => void
}) {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const [picking, setPicking] = useState(false)
  const types = useWorkoutTypes([draft.type])
  const [discarding, setDiscarding] = useState(false)
  const count = loggedSets(draft)
  const timed = Boolean(draft.startedAt)
  // Follows the timer until it is corrected, for when finishing was forgotten.
  const [typedMinutes, setTypedMinutes] = useState<string | null>(null)
  const running = draft.startedAt && !forgotten(draft.startedAt) ? draft.startedAt : null
  const minutes = () => typedMinutes ?? (running ? String(minutesSince(running)) : '')
  const minutesError = numberError(minutes(), { min: 1, max: maxMinutes })
  const plan = useMutation({
    mutationFn: (type: string) => cache.fetchQuery(queries.plan(draft.date, type)),
    onSuccess: (found, type) => {
      // A type without a plan of its own can answer with another type's.
      const exercises = applyPlan(draft.exercises, found && nameKey(found.workoutType) === nameKey(type) ? found : null)
      void change({ ...draft, type, exercises, current: 0 })
    },
  })

  const save = useSave({
    save: async (finished: WorkoutDraft) => {
      const body = toWorkout(finished, numberFrom(minutes()))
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
      void end().then(() => navigate(`/training/workouts/${result.id}${isApp ? '?done' : ''}`, { replace: true }))
    },
  })

  function add(names: string[]) {
    const exercises = [...draft.exercises, ...names.map((name) => ({ name, plan: null, targets: [], sets: [] }))]
    void change({ ...draft, exercises, current: started ? draft.exercises.length : 0 })
    if (started) back()
  }

  return (
    <div className="phone-page workout-overview">
      <header className="logger-bar">
        {started && draft.exercises.length > 0 ? (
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
        {started && draft.startedAt && <Elapsed since={draft.startedAt} />}
      </header>
      <h1>{draft.type ? workoutType(draft.type) : 'Log workout'}</h1>
      <p className="muted">
        {fullDate(draft.date)}.{' '}
        {started
          ? `${count} ${count === 1 ? 'set' : 'sets'} logged.`
          : `${draft.exercises.length} ${draft.exercises.length === 1 ? 'exercise' : 'exercises'}.`}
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
            {types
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
          {draft.exercises.map((exercise, index) => {
            const row = (
              <>
                <span className={`row-icon ${exercise.sets.length ? 'row-done' : ''}`}>
                  {exercise.sets.length ? <Check size={20} aria-hidden="true" /> : index + 1}
                </span>
                <span className="row-text">
                  <strong>{exercise.name}</strong>
                  <span className="muted small">
                    {started ? exercise.sets.map(setText).join(', ') || 'No sets logged' : guidance(exercise)}
                  </span>
                </span>
              </>
            )
            return (
              <li key={`${exercise.name}-${index}`}>
                {started ? (
                  <button type="button" className="phone-row" onClick={() => open(index)}>
                    {row}
                    <ChevronRight size={20} className="row-end" aria-hidden="true" />
                  </button>
                ) : (
                  <div className="phone-row">{row}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Button onClick={() => setPicking(true)}>
        <Plus size={20} aria-hidden="true" />
        Add exercises
      </Button>
      <ExercisePicker
        open={picking}
        close={() => setPicking(false)}
        taken={draft.exercises.map((exercise) => exercise.name)}
        onAdd={add}
      />
      {!started ? (
        <>
          <Button variant="primary" className="log-set" disabled={plan.isPending} onClick={start}>
            {draft.date === localDate() ? 'Start workout' : 'Log workout'}
          </Button>
          <div className="overview-links">
            <Button asChild variant="ghost">
              <Link replace to={`${workoutLogUrl(draft.date)}?form`}>
                Log a rest day or missed workout
              </Link>
            </Button>
          </div>
        </>
      ) : (
        <>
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
          <Field
            label="Duration (minutes)"
            error={minutesError}
            hint={
              running
                ? 'Change it if you forgot to stop'
                : timed
                  ? 'The timer was left running. How long did it take?'
                  : 'Optional'
            }
          >
            {(props) => (
              <Input
                {...props}
                inputMode="numeric"
                value={minutes()}
                onChange={(event) => setTypedMinutes(event.target.value)}
              />
            )}
          </Field>
          {save.isError && <ErrorState error={save.error} retry={save.retry} />}
          <Button
            variant="primary"
            className="log-set"
            disabled={!count || !draft.type || Boolean(minutesError) || save.isPending}
            onClick={() => save.submit(draft)}
          >
            {save.isPending ? 'Saving…' : 'Finish workout'}
          </Button>
          {(!count || !draft.type) && (
            <p className="muted small">
              {count ? 'Choose a workout type to finish.' : 'Log at least one set to finish this workout.'}
            </p>
          )}
          {discarding ? (
            <div className="discard" role="group" aria-label="Discard workout">
              <p>
                {count
                  ? `Discard ${count} logged ${count === 1 ? 'set' : 'sets'}? This can’t be undone.`
                  : 'Discard this workout?'}
              </p>
              <Button onClick={() => setDiscarding(false)}>Keep</Button>
              <Button
                className="button-danger"
                onClick={() => void end().then((cleared) => cleared && navigate('/', { replace: true }))}
              >
                Discard
              </Button>
            </div>
          ) : (
            <div className="overview-links">
              <Button variant="ghost" disabled={save.isPending} onClick={() => setDiscarding(true)}>
                Discard workout
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

const live = () => import('../../local/live')

type Opened = { draft: WorkoutDraft; inProgress: boolean; startNow: boolean }

function Logger({ draft: initial, inProgress, startNow }: Opened) {
  const cache = useQueryClient()
  const [draft, setDraft] = useState(initial)
  const [started, setStarted] = useState(inProgress)
  const [search, setSearch] = useSearchParams()
  const finishing = search.has('finish')
  const [atEnd, setAtEnd] = useState(!inProgress || !initial.exercises.length)
  // Stop on the card opens this screen at its last step, also when it is already open.
  const overview = !started || atEnd || finishing
  const [saved, setSaved] = useState<'idle' | 'saved' | 'failed'>('idle')

  async function change(next: WorkoutDraft) {
    setDraft(next)
    // Looking at a workout does not start it.
    if (started) await store(next)
  }
  async function store(next: WorkoutDraft | null) {
    try {
      await saveDraft(next)
      cache.setQueryData(draftQuery.queryKey, next)
      setSaved('saved')
      return true
    } catch {
      setSaved('failed')
      return false
    }
  }
  function start() {
    // A past day is written down afterwards, so there is nothing to time.
    const next = draft.date === localDate() ? { ...draft, startedAt: new Date().toISOString() } : draft
    setDraft(next)
    setStarted(true)
    setAtEnd(!next.exercises.length)
    void store(next)
    window.scrollTo(0, 0)
  }
  // Start buttons skip the preview.
  useEffect(() => {
    if (!search.has('start')) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starting also saves the draft and the time
    if (startNow && !started) start()
    setSearch(
      (params) => {
        params.delete('start')
        return params
      },
      { replace: true },
    )
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  async function end() {
    const cleared = await store(null)
    if (cleared && isApp) void live().then(({ hideLive }) => hideLive())
    return cleared
  }
  // The card follows every set, and stays after leaving until the workout is finished or discarded.
  useEffect(() => {
    if (isApp && started) void live().then(({ showLive }) => showLive(draft))
  }, [draft, started])
  useEffect(() => {
    if (!isApp || !started) return
    void live().then(({ overLock }) => overLock(true))
    return () => {
      void live().then(({ overLock }) => overLock(false))
    }
  }, [started])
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
  if (startNow && !started) return <Loading label="Starting workout" />
  if (overview || !exercise)
    return (
      <>
        {failure}
        <Overview draft={draft} started={started} start={start} end={end} change={change} open={open} back={showSets} />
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
        <Minimize />
        <Button variant="ghost" onClick={finish}>
          {draft.type ? workoutType(draft.type) : 'Workout'}, exercise {current + 1} of {exercises.length}
        </Button>
        {draft.startedAt && <Elapsed since={draft.startedAt} />}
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
  // Continues the day's own record when the address does not name one, so the day does not get a second.
  const onDay = useQuery({ ...queries.workouts({ from: date, to: date }), enabled: fresh && id === '' })
  const [initial, setInitial] = useState<Opened | null>(null)

  if (initial) return <Logger {...initial} />
  if (draft.data?.date === date) {
    setInitial({ draft: draft.data, inProgress: true, startNow: false })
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
  const failed = [draft, plan, planned, onDay].find((query) => query.isError)
  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  if (draft.isPending || plan.isPending || (id ? planned.isPending : onDay.isPending))
    return <Loading label="Loading workout" />
  const own = onDay.data?.find(
    (item) =>
      !isRest(item.workoutType) &&
      (!type || nameKey(item.workoutType) === nameKey(type)) &&
      item.status !== 'COMPLETED',
  )
  const found = planned.data ?? own
  const workout = found && found.status !== 'COMPLETED' ? found : null
  const chosen = workout?.workoutType ?? plan.data?.workoutType ?? type ?? ''
  const next = startDraft(date, isRest(chosen) ? '' : chosen, plan.data ?? null, workout)
  // Without exercises there is something to choose first. A finished day needs a second look, unless a workout was named.
  const finished = onDay.data?.some((item) => item.status === 'COMPLETED' && !isRest(item.workoutType))
  setInitial({
    draft: next,
    inProgress: false,
    startNow:
      search.has('start') &&
      date === localDate() &&
      Boolean(next.type && next.exercises.length) &&
      (type != null || !finished),
  })
  return null
}
