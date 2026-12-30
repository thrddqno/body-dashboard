import { useQuery } from '@tanstack/react-query'
import { Check, ChevronRight, CloudCheck, Dumbbell, Grid3x3, Moon, Plus, Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isApp } from '../../api/client'
import type { Dashboard, DashboardDay, TrainingPlan, WeeklyAnalytics } from '../../api/contracts'
import { queries } from '../../api/queries'
import { ErrorState, Loading } from '../../components/shared'
import { Button } from '../../components/ui'
import { dateLabel, formatValue, fullDate, shortDate, syncTime, workoutType } from '../../utils/format'
import { PlanDetails } from '../dashboard/SessionPanel'
import { statusLabels } from '../dashboard/status'
import { DownloadGuide } from '../session-guide/DownloadGuide'
import { loggedSets, type WorkoutDraft } from '../workout-logger/draft'
import { draftQuery } from '../workout-logger/draftStorage'
import { Elapsed } from '../workout-logger/Elapsed'
import { sessionUrl, workoutLogUrl } from '../workouts/links'
import { monthRange, recapMonth } from '../training-year/squares'
import { DayMark } from './DayMark'
import { ExerciseFigure } from '../exercises/ExerciseFigure'

function planSummary(plan: TrainingPlan) {
  const { exercises } = plan
  const sets = exercises.reduce((sum, item) => sum + (item.sets ?? 0), 0)
  const count = `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'}`
  return exercises.every((item) => item.sets != null) ? `${count}, ${sets} sets` : count
}

const setCount = (draft: WorkoutDraft) => `${loggedSets(draft)} ${loggedSets(draft) === 1 ? 'set' : 'sets'} logged`

function Session({
  day,
  today,
  plan,
  draft,
}: {
  day: DashboardDay
  today: string
  plan: ReturnType<typeof useQuery<TrainingPlan | null>>
  draft: WorkoutDraft | null | undefined
}) {
  const { date, session, status } = day
  const isToday = date === today
  const resting = status === 'REST' || status === 'NO_PLAN'
  const title = resting ? (status === 'REST' ? 'Rest day' : 'No plan') : workoutType(day.workoutType ?? 'Workout')
  const label =
    draft?.date === date
      ? 'In progress'
      : isToday
        ? status === 'DONE'
          ? 'Done today'
          : resting
            ? 'Today'
            : 'Today’s workout'
        : `${dateLabel(date, { weekday: 'long' })}, ${statusLabels[status].toLowerCase()}`
  let action: ReactNode = null
  if (draft?.date === date)
    action = (
      <Button asChild variant="primary" className="hero-action">
        <Link to={workoutLogUrl(date)}>Continue workout</Link>
      </Button>
    )
  else if (session && !resting && session.status !== 'PLANNED')
    action = (
      <Button asChild variant={status === 'DONE' ? 'secondary' : 'primary'} className="hero-action">
        <Link to={`/training/workouts/${session.id}`}>View workout</Link>
      </Button>
    )
  else if (date <= today)
    action = (
      <Button asChild variant={resting ? 'secondary' : 'primary'} className="hero-action">
        <Link to={sessionUrl(date, day)}>{resting ? 'Log a workout' : isToday ? 'View workout' : 'Log workout'}</Link>
      </Button>
    )
  const first = plan.data?.exercises[0]?.name
  const shown = draft?.date === date ? draft.exercises[draft.current]?.name : resting ? undefined : first
  return (
    <section className={`hero hero-${status.toLowerCase()}`} aria-label={fullDate(date)}>
      {shown && <ExerciseFigure name={shown} />}
      <p className="hero-label">{label}</p>
      <h2>{draft?.date === date ? workoutType(draft.type) : title}</h2>
      {draft?.date === date ? (
        <p className="muted">
          {draft.startedAt && (
            <>
              <Elapsed since={draft.startedAt} />,{' '}
            </>
          )}
          {setCount(draft)}
        </p>
      ) : plan.isPending ? (
        <Loading compact label="Loading training plan" />
      ) : plan.isError ? (
        <ErrorState error={plan.error} retry={() => void plan.refetch()} />
      ) : (
        !resting &&
        plan.data &&
        plan.data.exercises.length > 0 && (
          <p className="muted">
            {planSummary(plan.data)}
            {status !== 'DONE' && first && (
              <>
                <br />
                Starts with {first}
              </>
            )}
          </p>
        )
      )}
      {action}
    </section>
  )
}

function CheckRow({
  to,
  done,
  icon: Icon,
  title,
  detail,
}: {
  to: string
  done: boolean
  icon: typeof Check
  title: string
  detail: string
}) {
  return (
    <Link className="phone-row" to={to}>
      <span className={`row-icon ${done ? 'row-done' : 'row-todo'}`}>
        {done ? <Check size={20} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
      </span>
      <span className="row-text">
        <strong>{title}</strong>
        <span className="muted small">{detail}</span>
      </span>
      {!done && <Plus size={20} className="row-end" aria-hidden="true" />}
    </Link>
  )
}

function StillToLog({ data, draft }: { data: Dashboard; draft: WorkoutDraft | null | undefined }) {
  const today = data.today.date
  const latest = data.body.recentMetrics[0]
  const weighed = latest?.date === today
  const log = data.today.dailyLog
  const missing = [
    log?.sleepMinutes == null && 'sleep',
    log?.steps == null && 'steps',
    log?.estimatedCalories == null && 'food',
  ].filter(Boolean) as string[]
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : (missing[0] ?? '')
  return (
    <section className="phone-list" aria-label="Today’s records">
      {draft && draft.date !== today && (
        <CheckRow
          to={workoutLogUrl(draft.date)}
          done={false}
          icon={Dumbbell}
          title={`Unfinished ${workoutType(draft.type)}`}
          detail={`${shortDate(draft.date)}, ${setCount(draft)}`}
        />
      )}
      <CheckRow
        to={weighed ? '/progress' : '/progress?new'}
        done={weighed}
        icon={Scale}
        title="Weight"
        detail={
          !latest
            ? 'Not logged yet'
            : weighed
              ? `${formatValue(latest.weightKg, 'kg')} today`
              : `${formatValue(latest.weightKg, 'kg')} on ${shortDate(latest.date)}`
        }
      />
      <CheckRow
        to={`/daily-log/${today}`}
        done={!missing.length}
        icon={Moon}
        title="Daily log"
        detail={missing.length ? `${list[0]!.toUpperCase()}${list.slice(1)} missing` : 'Sleep, steps and food logged'}
      />
    </section>
  )
}

/** Only in the app, which can share pictures. */
function MonthRecap({ today }: { today: string }) {
  const month = isApp ? recapMonth(today) : null
  const range = monthRange(month ?? today.slice(0, 7))
  const days = useQuery({ ...queries.trainingDays(range), enabled: Boolean(month) }).data?.days
  if (!month || !days?.length) return null
  return (
    <nav className="phone-list" aria-label="Month recap">
      <Link className="phone-row" to={`/training/year/${month}?share`}>
        <span className="row-icon">
          <Grid3x3 size={20} aria-hidden="true" />
        </span>
        <span className="row-text">
          <strong>Your {dateLabel(range.from, { month: 'long' })}</strong>
          <span className="muted small">
            {days.length} training {days.length === 1 ? 'day' : 'days'}. See and share it
          </span>
        </span>
        <ChevronRight size={20} className="row-end" aria-hidden="true" />
      </Link>
    </nav>
  )
}

export function PhoneToday({ data, weekly }: { data: Dashboard; weekly?: WeeklyAnalytics }) {
  const today = data.today.date
  const [selection, setSelection] = useState(today)
  const draft = useQuery(draftQuery).data
  const day = data.week.find((item) => item.date === selection) ?? data.week[0]
  const plan = useQuery(queries.plan(day?.date ?? today, day?.plannedWorkoutType ?? undefined))
  return (
    <div className="phone-page">
      <header className="phone-title">
        <h1>
          <span className="sr-only">Today, </span>
          {dateLabel(today, { weekday: 'long' })}
        </h1>
        {weekly?.syncedAt && (
          <Link to="/you/data" className="muted small">
            <CloudCheck size={16} aria-hidden="true" />
            Synced {syncTime(weekly.syncedAt)}
          </Link>
        )}
      </header>
      {day && <Session day={day} today={today} plan={plan} draft={draft} />}
      <MonthRecap today={today} />
      <StillToLog data={data} draft={draft} />
      <div className="phone-week" role="group" aria-label="Training week">
        {data.week.map((item) => (
          <button
            key={item.date}
            type="button"
            aria-pressed={item.date === selection}
            aria-label={`${fullDate(item.date)}, ${item.workoutType ? `${workoutType(item.workoutType)}, ` : ''}${statusLabels[item.status]}`}
            onClick={() => setSelection(item.date)}
          >
            {dateLabel(item.date, { weekday: 'short' })}
            <DayMark status={item.status} />
            {item.status === 'PLANNED' ? 'Plan' : item.status === 'NO_PLAN' ? 'None' : statusLabels[item.status]}
          </button>
        ))}
      </div>
      {plan.data && plan.data.exercises.length > 0 && (
        <section className="panel plan-panel" aria-label="Plan">
          <PlanDetails plan={plan.data} />
          {!isApp && day?.status !== 'DONE' && <DownloadGuide plan={plan.data} />}
        </section>
      )}
    </div>
  )
}
