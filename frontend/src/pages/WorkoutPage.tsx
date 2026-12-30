import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { queries } from '../api/queries'
import { ErrorState, Loading, NotFound, PageHeader } from '../components/shared'
import { Field, Input } from '../components/ui'
import { WorkoutEditor } from '../features/workout-editor/WorkoutEditor'
import { WorkoutLogger } from '../features/workout-logger/WorkoutLogger'
import { workoutLogUrl } from '../features/workouts/links'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { fullDate, isDate, localDate } from '../utils/format'

function NewWorkout({ date, type }: { date: string; type?: string }) {
  const plan = useQuery(queries.plan(date, type))
  const [search] = useSearchParams()
  const navigate = useNavigate()
  return (
    <>
      <PageHeader back="/" title="Log workout" description={fullDate(date)} />
      <div className="editor-date">
        <Field label="Session date">
          {(props) => (
            <Input
              {...props}
              type="date"
              max={localDate()}
              value={date}
              onChange={(event) => {
                if (isDate(event.target.value))
                  void navigate(workoutLogUrl(event.target.value) + (search.has('form') ? '?form' : ''), {
                    replace: true,
                  })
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

/** Logging one day's workout. */
export function WorkoutPage() {
  const { date = '' } = useParams()
  const [search] = useSearchParams()
  const mobile = useMedia(mobileMedia)
  const type = search.get('type') || undefined
  if (!isDate(date)) return <NotFound title="Date not found" message="Choose a valid workout date." />
  if (date > localDate())
    return (
      <NotFound title="Not yet" message={`${fullDate(date)} is still to come. Log this workout on the day itself.`} />
    )
  if (mobile && !search.has('form')) return <WorkoutLogger key={date} date={date} type={type} />
  return <NewWorkout date={date} type={type} />
}
