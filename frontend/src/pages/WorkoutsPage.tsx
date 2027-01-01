import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { isApp } from '../api/client'
import { queries } from '../api/queries'
import { trainingTabs } from '../app/navigation'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Button, Choices, Field, SelectField } from '../components/ui'
import { WorkoutTable } from '../components/WorkoutTable'
import { DayMark } from '../features/today/DayMark'
import { workoutFacts } from '../features/workouts/facts'
import { historyKey, historyUrl, type HistoryRow } from '../features/workouts/history'
import { workoutLogUrl } from '../features/workouts/links'
import { isRest, nameKey } from '../features/workouts/rest'
import { statusOptions } from '../features/workouts/status'
import { legacyWorkoutTypes, useWorkoutTypes } from '../features/workouts/types'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { dateLabel, localDate, recordDate, workoutType } from '../utils/format'

const HistoryCards = isApp ? lazy(() => import('../local/HistoryCards')) : null

const pageSizes = [7, 15, 30].map((size) => ({ value: String(size), label: String(size) }))
const filters = [{ value: 'all', label: 'All statuses' }, ...statusOptions]

export function WorkoutsPage() {
  const mobile = useMedia(mobileMedia)
  const dashboard = useQuery(queries.dashboard())
  const today = dashboard.data?.today.date ?? localDate()
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(mobile ? 15 : 7)
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('all')
  const [restDays, setRestDays] = useState(false)
  const [photosOnly, setPhotosOnly] = useState(false)
  const photos = useQuery({
    queryKey: ['phone', 'photos'],
    queryFn: async () => (await import('../local/photos')).listPhotos(),
    enabled: isApp,
  })
  const [search, setSearch] = useSearchParams()
  const asked = search.get('month')
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : null
  const filtering = month != null || photosOnly || status !== 'all' || type !== 'all'
  const result = useQuery(queries.history(today))
  const types = useWorkoutTypes([
    ...legacyWorkoutTypes,
    ...(type === 'all' ? [] : [type]),
    ...(result.data ?? []).map((workout) => workout.workoutType),
  ])
  // Asking for the type Rest shows them too.
  const withRest = restDays || isRest(type)
  const inMonth = result.data?.filter((workout) => !month || workout.date.startsWith(month)) ?? []
  const matches = inMonth.filter(
    (workout) =>
      (isRest(workout.workoutType) ? withRest && status === 'all' : status === 'all' || workout.status === status) &&
      (type === 'all' || nameKey(workout.workoutType) === nameKey(type)) &&
      (!photosOnly || String(workout.id) in (photos.data ?? {})),
  )
  const workouts = matches.slice(page * size, (page + 1) * size)
  const total = matches.length
  const pages = Math.ceil(total / size)
  return (
    <>
      <PageHeader
        title="Training"
        tabs={trainingTabs}
        action={
          // Phones have the round button between the tabs.
          !mobile && (
            <Button asChild variant="primary">
              <Link to={workoutLogUrl(today)}>
                <Plus size={17} />
                Log workout
              </Link>
            </Button>
          )
        }
      />
      <Panel className="history-panel" title="Session history">
        {isApp && (
          <Choices
            label="Show"
            className="history-chips"
            value={photosOnly ? 'photos' : 'all'}
            options={[
              { value: 'all', label: 'All' },
              { value: 'photos', label: 'Photos' },
            ]}
            onChange={(shown) => {
              setPage(0)
              setPhotosOnly(shown === 'photos')
            }}
          />
        )}
        {month && (
          <Button
            className="history-month"
            onClick={() => {
              setPage(0)
              setSearch({}, { replace: true })
            }}
          >
            {dateLabel(`${month}-01`, { month: 'long', year: 'numeric' })}
            <X size={16} aria-hidden="true" />
            <span className="sr-only">, show all months</span>
          </Button>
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
                options={[{ value: 'all', label: 'All workout types' }, ...types]}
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
              filtering
                ? photosOnly
                  ? 'No workouts with a photo match.'
                  : 'No sessions match these filters.'
                : 'No workouts recorded yet.'
            }
            action={
              filtering ? (
                <Button
                  onClick={() => {
                    setPage(0)
                    setStatus('all')
                    setType('all')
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
        {mobile && size < total && (
          <Button className="show-more" onClick={() => setSize(size + 15)}>
            Show more
          </Button>
        )}
        <div className="pagination">
          {inMonth.some((workout) => isRest(workout.workoutType)) && (
            <Button
              onClick={() => {
                setPage(0)
                setRestDays(!restDays)
              }}
            >
              {restDays ? 'Hide rest days' : 'Show rest days'}
            </Button>
          )}
          <p className="muted small" aria-live="polite">
            {result.isSuccess && (total > 0 ? `${total} ${total === 1 ? 'session' : 'sessions'}` : '0 sessions')}
          </p>
          <div className="pagination-controls wide-only">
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

function WorkoutRows({ workouts }: { workouts: HistoryRow[] }) {
  return (
    <ul className="phone-list" aria-label="Workout history">
      {workouts.map((workout) => {
        const { date, status, workoutType: type } = workout
        const facts = workoutFacts(workout)
        return (
          <li key={historyKey(workout)}>
            <Link className="phone-row" to={historyUrl(workout)}>
              <DayMark status={isRest(type) ? 'REST' : status === 'COMPLETED' ? 'DONE' : status} />
              <span className="row-text">
                <strong>{workoutType(type)}</strong>
                <span className="muted small">
                  {[
                    recordDate(date),
                    ...(facts.length || isRest(type)
                      ? facts
                      : [statusOptions.find((option) => option.value === status)?.label.toLowerCase()]),
                  ].join(', ')}
                </span>
              </span>
              <ChevronRight size={20} className="row-end" aria-hidden="true" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
