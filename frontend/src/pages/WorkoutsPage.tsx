import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { isApp } from '../api/client'
import type { WorkoutSummary } from '../api/contracts'
import { queries } from '../api/queries'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Button, Field, Input, SelectField } from '../components/ui'
import { WorkoutTable } from '../components/WorkoutTable'
import { WorkoutEditor } from '../features/workout-editor/WorkoutEditor'
import { DayMark } from '../features/phone/DayMark'
import { WorkoutLogger } from '../features/workout-logger/WorkoutLogger'
import { workoutLogUrl } from '../features/workouts/links'
import { isRest } from '../features/workouts/rest'
import { statusOptions } from '../features/workouts/status'
import { legacyWorkoutTypes, workoutTypeOptions } from '../features/workouts/types'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { fullDate, isDate, localDate, recordDate, workoutType } from '../utils/format'

const HistoryCards = isApp ? lazy(() => import('../local/HistoryCards')) : null

const pageSizes = [7, 15, 30].map((size) => ({ value: String(size), label: String(size) }))
const filters = [{ value: 'all', label: 'All statuses' }, ...statusOptions]

function History({ today }: { today: string }) {
  const mobile = useMedia(mobileMedia)
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(7)
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('')
  const [photosOnly, setPhotosOnly] = useState(false)
  const photos = useQuery({
    queryKey: ['phone', 'photos'],
    queryFn: async () => (await import('../local/photos')).listPhotos(),
    enabled: isApp,
  })
  const filtered = photosOnly || status !== 'all' || type.trim() !== ''
  const paginated = useQuery({ ...queries.workoutPage(page, size), enabled: !filtered })
  const all = useQuery({ ...queries.workouts(), enabled: filtered })
  const result = filtered ? all : paginated
  const matches =
    all.data?.filter(
      (workout) =>
        (status === 'all' || workout.status === status) &&
        (!type || workout.workoutType === type) &&
        (!photosOnly || String(workout.id) in (photos.data ?? {})),
    ) ?? []
  const workouts = filtered ? matches.slice(page * size, (page + 1) * size) : (paginated.data?.workouts ?? [])
  const total = filtered ? matches.length : (paginated.data?.totalElements ?? 0)
  const pages = filtered ? Math.ceil(total / size) : (paginated.data?.totalPages ?? 0)
  return (
    <>
      <PageHeader
        context="Training"
        title="Workouts"
        description="Browse your sessions or log a workout."
        action={
          <Button asChild variant="primary">
            <Link to={workoutLogUrl(today)}>
              <Plus size={17} />
              Log workout
            </Link>
          </Button>
        }
      />
      <Panel
        title="Session history"
        subtitle={mobile ? undefined : 'Logged volume is unavailable from the workout API.'}
      >
        {isApp && (
          <div className="history-chips" role="group" aria-label="Show">
            {[false, true].map((only) => (
              <button
                key={String(only)}
                type="button"
                aria-pressed={photosOnly === only}
                onClick={() => {
                  setPage(0)
                  setPhotosOnly(only)
                }}
              >
                {only ? 'Photos' : 'All'}
              </button>
            ))}
          </div>
        )}
        <div className="history-filters">
          <Field label="Workout type">
            {(props) => (
              <SelectField
                {...props}
                value={type}
                onChange={(value) => {
                  setPage(0)
                  setType(value)
                }}
                options={[
                  { value: '', label: 'All workout types' },
                  ...workoutTypeOptions([
                    ...legacyWorkoutTypes,
                    type,
                    ...(all.data ?? paginated.data?.workouts ?? []).map((workout) => workout.workoutType),
                  ]),
                ]}
              />
            )}
          </Field>
          <Field label="Status">
            {(props) => (
              <SelectField
                {...props}
                options={filters}
                value={status}
                onChange={(value) => {
                  setPage(0)
                  setStatus(value)
                }}
              />
            )}
          </Field>
        </div>
        {result.isPending ? (
          <Loading label="Loading workouts" />
        ) : result.isError ? (
          <ErrorState error={result.error} retry={() => void result.refetch()} />
        ) : workouts.length ? (
          HistoryCards ? (
            <Suspense fallback={<Loading label="Loading workouts" />}>
              <HistoryCards workouts={workouts} />
            </Suspense>
          ) : mobile ? (
            <WorkoutRows workouts={workouts} />
          ) : (
            <WorkoutTable workouts={workouts} />
          )
        ) : (
          <Empty
            message={
              filtered
                ? photosOnly
                  ? 'No workouts with a photo match.'
                  : 'No sessions match these filters.'
                : 'No workouts recorded yet.'
            }
            action={
              filtered ? (
                <Button
                  onClick={() => {
                    setPage(0)
                    setStatus('all')
                    setType('')
                    setPhotosOnly(false)
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button asChild>
                  <Link to={workoutLogUrl(today)}>Log your first workout</Link>
                </Button>
              )
            }
          />
        )}
        <div className="pagination">
          <p className="muted small" aria-live="polite">
            {result.isSuccess && (total > 0 ? `${total} ${total === 1 ? 'session' : 'sessions'}` : '0 sessions')}
          </p>
          <div className="pagination-controls">
            <Field label="Per page">
              {(props) => (
                <SelectField
                  {...props}
                  value={String(size)}
                  options={pageSizes}
                  onChange={(value) => {
                    setPage(0)
                    setSize(Number(value))
                  }}
                />
              )}
            </Field>
            <Button
              className="icon-button"
              disabled={page === 0}
              aria-label="Previous page"
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={18} />
            </Button>
            <span className="small">{pages ? `Page ${page + 1} of ${pages}` : 'Page 1'}</span>
            <Button
              className="icon-button"
              disabled={page + 1 >= pages}
              aria-label="Next page"
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={18} />
            </Button>
          </div>
        </div>
      </Panel>
    </>
  )
}

function WorkoutRows({ workouts }: { workouts: WorkoutSummary[] }) {
  return (
    <ul className="workout-rows" aria-label="Workout history">
      {workouts.map(({ id, date, status, workoutType: type }) => (
        <li key={id}>
          <Link className="phone-row" to={`/workouts/${id}`}>
            <DayMark status={isRest(type) ? 'REST' : status === 'COMPLETED' ? 'DONE' : status} />
            <span>
              <strong>{workoutType(type)}</strong>
              <span className="muted small">
                {recordDate(date)}, {statusOptions.find((option) => option.value === status)?.label.toLowerCase()}
              </span>
            </span>
            <ChevronRight size={20} className="row-end" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function NewWorkout({ date, type }: { date: string; type?: string }) {
  const plan = useQuery(queries.plan(date, type))
  const [search, setSearch] = useSearchParams()
  return (
    <>
      <PageHeader
        context="Workout log"
        title="Log workout"
        description={fullDate(date)}
        action={
          <Button asChild>
            <Link to="/workouts">
              <ArrowLeft size={16} />
              Session history
            </Link>
          </Button>
        }
      />
      <div className="editor-date">
        <Field label="Session date">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={date}
              onChange={(event) => {
                if (isDate(event.target.value))
                  setSearch({ log: event.target.value, ...(search.has('form') && { form: '' }) }, { replace: true })
              }}
            />
          )}
        </Field>
        {plan.data?.title && <p className="muted">{plan.data.title}</p>}
      </div>
      {plan.isPending ? (
        <Loading label="Loading schedule" />
      ) : plan.isError ? (
        <ErrorState error={plan.error} retry={() => void plan.refetch()} />
      ) : (
        <WorkoutEditor
          key={`${date}-${type ?? ''}`}
          date={date}
          plan={plan.data}
          typeOverride={plan.data?.workoutType ?? type}
        />
      )}
    </>
  )
}

export function WorkoutsPage() {
  const [search] = useSearchParams()
  const mobile = useMedia(mobileMedia)
  const dashboard = useQuery(queries.dashboard())
  const today = dashboard.data?.today.date ?? localDate()
  const log = search.get('log')
  if (log && isDate(log) && mobile && !search.has('form'))
    return <WorkoutLogger key={log} date={log} type={search.get('type') || undefined} />
  if (log && isDate(log)) return <NewWorkout date={log} type={search.get('type') || undefined} />
  return <History today={today} />
}
