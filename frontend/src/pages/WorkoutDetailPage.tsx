import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, Dumbbell, Pencil, Share2 } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api, isApp } from '../api/client'
import type { Workout, WorkoutStatus } from '../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../api/queries'
import { Empty, ErrorState, Loading, NotFound, PageHeader, Panel, Status } from '../components/shared'
import { CompareBars, Compared, Tile, Tiles } from '../components/tiles'
import { Button, Field, SelectField, Table } from '../components/ui'
import { WorkoutEditor } from '../features/workout-editor/WorkoutEditor'
import { SettingsList } from '../features/settings/SettingsList'
import { counted, timeBefore, workoutFacts } from '../features/workouts/facts'
import { isRest } from '../features/workouts/rest'
import { statusOptions } from '../features/workouts/status'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { useSave } from '../hooks/useSave'
import { useUnsavedChanges } from '../hooks/useUnsavedChanges'
import { durationText, formatValue, fullDate, shortDate, workoutType } from '../utils/format'

const ShareWorkout = isApp ? lazy(() => import('../local/ShareWorkout')) : null

function WorkoutStatusPanel({ workout }: { workout: Workout }) {
  const cache = useQueryClient()
  const mobile = useMedia(mobileMedia)
  const id = String(workout.id)
  const [status, setStatus] = useState(workout.status)
  const unsaved = useUnsavedChanges(status !== workout.status, 'The new status will not be saved.')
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
      {unsaved.question}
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

/** What was done, beside the last workout of the same name. */
function WorkoutTiles({ workout }: { workout: Workout }) {
  const all = useQuery(queries.workouts()).data
  const before = all && timeBefore(workout, all)
  const when = before ? `on ${shortDate(before.date)}` : ''
  const { volumeKg, sets, durationMinutes, newRecords } = workout
  return (
    <Tiles label="Workout totals">
      <Tile title="Kg lifted" icon={Dumbbell} value={Math.round(volumeKg)} size="lead">
        <Compared now={Math.round(volumeKg)} before={before && Math.round(before.volumeKg)} when={when} />
        <CompareBars
          rows={[
            { label: 'This time', value: volumeKg },
            { label: 'Last time', value: before?.volumeKg },
          ]}
        />
        {newRecords > 0 && <p className="small">{counted(newRecords, 'new record')}</p>}
      </Tile>
      <Tile title="Sets" value={sets}>
        <Compared now={sets} before={before?.sets} when={when} />
      </Tile>
      <Tile title="Time" value={durationMinutes ? durationText(durationMinutes) : null}>
        <Compared now={durationMinutes} before={before?.durationMinutes} unit="min" when={when} />
      </Tile>
    </Tiles>
  )
}

function WorkoutDetails({ workout }: { workout: Workout }) {
  const [editing, setEditing] = useState(false)
  const completed = workout.status === 'COMPLETED'
  const totals = completed && workout.sets > 0 && !editing
  return (
    <>
      <PageHeader
        back="/training/history"
        title={workoutType(workout.workoutType)}
        description={
          <>
            <time dateTime={workout.date}>{fullDate(workout.date)}</time>
            {!totals && workoutFacts(workout).map((fact) => `, ${fact}`)}
          </>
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
        <div className="detail-grid">
          <div className="page-stack">
            {totals && <WorkoutTiles workout={workout} />}
            {workout.exercises.length ? (
              workout.exercises.map((exercise) => (
                <Panel key={exercise.id} title={exercise.exerciseName}>
                  {exercise.sets.length ? (
                    <Table
                      label={`${exercise.exerciseName} sets`}
                      className={exercise.sets.some((set) => set.warmup) ? '' : 'only-working'}
                    >
                      <thead>
                        <tr>
                          <th scope="col">Set</th>
                          <th scope="col">Load (kg)</th>
                          <th scope="col">Reps</th>
                          <th scope="col">RIR</th>
                          <th scope="col">Set type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exercise.sets.map((set) => (
                          <tr key={set.id}>
                            <th scope="row">{set.setNumber}</th>
                            <td>{formatValue(set.weightKg)}</td>
                            <td>{formatValue(set.reps)}</td>
                            <td>{formatValue(set.rir)}</td>
                            <td>{set.warmup ? 'Warm-up' : 'Working'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  ) : (
                    <Empty message="No sets were recorded for this exercise." />
                  )}
                </Panel>
              ))
            ) : (
              <Panel title="Exercises">
                <Empty message="No exercises were recorded." />
              </Panel>
            )}
          </div>
          <div className="page-stack">
            <WorkoutStatusPanel key={workout.status} workout={workout} />
            <Panel title="Session notes">
              {workout.notes ? <p className="record-notes">{workout.notes}</p> : <Empty message="No notes recorded." />}
            </Panel>
          </div>
        </div>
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
