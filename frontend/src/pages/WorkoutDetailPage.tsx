import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, Pencil, Share2 } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api, isApp } from '../api/client'
import type { Workout, WorkoutStatus } from '../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../api/queries'
import { Empty, ErrorState, Loading, NotFound, PageHeader, Panel, Status } from '../components/shared'
import { Button, Field, SelectField } from '../components/ui'
import { WorkoutEditor } from '../features/workout-editor/WorkoutEditor'
import { SettingsList } from '../features/settings/SettingsList'
import { isRest } from '../features/workouts/rest'
import { statusOptions } from '../features/workouts/status'
import { EverySet, LastWorkouts, WorkoutTotals } from '../features/workouts/WorkoutSets'
import { WorkoutValues } from '../features/workouts/WorkoutValues'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { useSave } from '../hooks/useSave'
import { useUnsavedChanges } from '../hooks/useUnsavedChanges'
import { durationText, fullDate, workoutType } from '../utils/format'

const ShareWorkout = isApp ? lazy(() => import('../local/ShareWorkout')) : null

function WorkoutStatusPanel({ workout, onDirty }: { workout: Workout; onDirty: (dirty: boolean) => void }) {
  const cache = useQueryClient()
  const mobile = useMedia(mobileMedia)
  const id = String(workout.id)
  const [status, setStatus] = useState(workout.status)
  useEffect(() => {
    onDirty(status !== workout.status)
    return () => onDirty(false)
  }, [status, workout.status, onDirty])
  const save = useSave({
    save: (selected: WorkoutStatus) => api.updateStatus(id, selected),
    success: 'Workout status updated.',
    onCommitted: (result) => {
      cache.setQueryData(queries.workout(id).queryKey, result)
      invalidateRecordViews(cache, queryKeys.workouts)
    },
  })
  if (mobile)
    return (
      <div>
        <SettingsList
          groups={[
            {
              title: 'Session status',
              items: [
                {
                  kind: 'choice',
                  label: 'Status',
                  icon: CircleCheck,
                  value: workout.status,
                  options: statusOptions,
                  disabled: save.isPending,
                  onChange: (next) => save.submit(next as WorkoutStatus),
                },
              ],
            },
          ]}
        />
        {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      </div>
    )
  return (
    <Panel title="Session status" action={<Status status={workout.status} />}>
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault()
          save.submit(status)
        }}
      >
        <Field label="Update status">
          {(props) => (
            <SelectField
              {...props}
              options={statusOptions}
              value={status}
              disabled={save.isPending}
              onChange={(next) => {
                setStatus(next as WorkoutStatus)
                if (save.isError) save.clear()
              }}
            />
          )}
        </Field>
        <Button type="submit" disabled={save.isPending || status === workout.status}>
          {save.isPending ? 'Updating…' : 'Update status'}
        </Button>
        {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      </form>
    </Panel>
  )
}

function EditWorkout({ workout, onCancel }: { workout: Workout; onCancel: () => void }) {
  const [withoutPlan, setWithoutPlan] = useState(false)
  const rest = isRest(workout.workoutType)
  const plan = useQuery({ ...queries.plan(workout.date, workout.workoutType), enabled: !rest && !withoutPlan })
  if (!rest && !withoutPlan && plan.data === undefined) {
    return (
      <section className="panel page-stack">
        {plan.isError ? (
          <>
            <ErrorState error={plan.error} retry={() => void plan.refetch()} />
            <Button onClick={() => setWithoutPlan(true)}>Edit without plan suggestions</Button>
          </>
        ) : (
          <Loading label="Loading planned exercises" />
        )}
        <Button onClick={onCancel}>Cancel edit</Button>
      </section>
    )
  }
  // Older workout types can receive a fallback schedule for a different type.
  const matchingPlan =
    !rest && !withoutPlan && plan.data?.workoutType === workout.workoutType.trim().toUpperCase() ? plan.data : null
  return <WorkoutEditor date={workout.date} plan={matchingPlan} workout={workout} onCancel={onCancel} />
}

/** Every set, then what else was saved with the workout. */
function WorkoutView({ workout }: { workout: Workout }) {
  const mobile = useMedia(mobileMedia)
  const [open, setOpen] = useState<'note' | 'time' | null>(null)
  const [dirty, setDirty] = useState({ status: false, value: false })
  const statusDirty = useCallback((status: boolean) => setDirty((current) => ({ ...current, status })), [])
  const valueDirty = useCallback((value: boolean) => setDirty((current) => ({ ...current, value })), [])
  const unsaved = useUnsavedChanges(dirty.status || dirty.value, 'What you changed will not be saved.')
  const { notes, durationMinutes } = workout
  const rest = isRest(workout.workoutType)
  const totals = workout.status === 'COMPLETED' && workout.sets > 0
  return (
    <div className="page-stack">
      {totals && <WorkoutTotals workout={workout} />}
      <div className="detail-grid">
        <div className="page-stack">
          {workout.exercises.length ? (
            <EverySet workout={workout} mobile={mobile} />
          ) : (
            !rest && (
              <Panel title="Exercises">
                <Empty message="No exercises were recorded." />
              </Panel>
            )
          )}
          {totals && <LastWorkouts workout={workout} />}
        </div>
        <div className="page-stack">
          {!rest && (
            <Panel title="Time" className="workout-value">
              <p className="muted">{durationMinutes ? durationText(durationMinutes) : 'Not recorded'}</p>
              <Button onClick={() => setOpen('time')}>{durationMinutes ? 'Change time' : 'Add time'}</Button>
            </Panel>
          )}
          <Panel title="Notes" className="workout-value">
            {notes ? <p className="record-notes">{notes}</p> : <p className="muted">No notes yet</p>}
            <Button onClick={() => setOpen('note')}>{notes ? 'Change note' : 'Add a note'}</Button>
          </Panel>
          <WorkoutStatusPanel key={workout.status} workout={workout} onDirty={statusDirty} />
        </div>
      </div>
      <WorkoutValues
        workout={workout}
        open={open}
        close={() => setOpen(null)}
        mobile={mobile}
        onDirty={valueDirty}
        ask={unsaved.ask}
      />
      {unsaved.question}
    </div>
  )
}

function WorkoutDetails({ workout }: { workout: Workout }) {
  const [editing, setEditing] = useState(false)
  const completed = workout.status === 'COMPLETED'
  return (
    <>
      <PageHeader
        back="/training/history"
        title={workoutType(workout.workoutType)}
        description={
          <span className="workout-date">
            <time dateTime={workout.date}>{fullDate(workout.date)}</time>
            {!editing && <Status status={workout.status} done={completed} />}
          </span>
        }
        action={
          !editing && (
            <>
              <Button variant={completed ? 'secondary' : 'primary'} onClick={() => setEditing(true)}>
                <Pencil size={16} aria-hidden="true" />
                <span className="action-label">Edit workout</span>
              </Button>
              {isApp && completed && !isRest(workout.workoutType) && (
                <Button asChild variant="primary">
                  <Link to="?done">
                    <Share2 size={16} aria-hidden="true" />
                    <span className="action-label">Photo and sharing</span>
                  </Link>
                </Button>
              )}
            </>
          )
        }
      />
      {editing ? (
        <EditWorkout workout={workout} onCancel={() => setEditing(false)} />
      ) : (
        <WorkoutView workout={workout} />
      )}
    </>
  )
}

export function WorkoutDetailPage() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const valid =
    (/^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9_223_372_036_854_775_807n) ||
    (isApp && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))
  const workout = useQuery({ ...queries.workout(id), enabled: valid })
  if (!valid || workout.data === null)
    return <NotFound title="Workout not found" message="This workout record could not be found." />
  if (!workout.data)
    return (
      <>
        <PageHeader back="/training/history" title="Workout detail" />
        {workout.isError ? (
          <ErrorState error={workout.error} retry={() => void workout.refetch()} />
        ) : (
          <Loading label="Loading workout" />
        )}
      </>
    )
  const step = (['done', 'camera', 'share'] as const).find((name) => search.has(name))
  if (ShareWorkout && step)
    return (
      <Suspense fallback={<Loading label="Loading workout" />}>
        <ShareWorkout workout={workout.data} step={step} />
      </Suspense>
    )
  return <WorkoutDetails key={id} workout={workout.data} />
}
