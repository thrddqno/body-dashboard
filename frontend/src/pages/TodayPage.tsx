import { NextUp } from '../features/next-up/NextUp'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowRight, CalendarRange, ClipboardList, Dumbbell, Scale, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { lazy, Suspense, useState } from 'react'
import { queries } from '../api/queries'
import type { Dashboard, DashboardDay, DayStatus, TrainingPlan } from '../api/contracts'
import { Badge, Button, Disclosure, Segments } from '../components/ui'
import { Empty, ErrorState, Loading, PageHeader, Panel, TextLink } from '../components/shared'
import { mobileMedia, useMedia } from '../utils/useMedia'
import { WorkoutTable } from '../components/WorkoutTable'
import { workoutLogUrl } from '../features/workouts'
import {
  dateLabel,
  dateRange,
  formatChange,
  formatValue,
  fullDate,
  minutesToHours,
  shortDate,
  workoutType,
} from '../utils/format'

import { DownloadGuide } from '../features/session-guide/DownloadGuide'

const TrendChart = lazy(() => import('../components/TrendChart'))

const trendOptions = ['Weight', 'Sleep', 'Steps', 'Calories'] as const
const trendUnits = { Weight: 'kg', Sleep: 'h', Steps: 'steps', Calories: 'kcal' }
const statusLabels: Record<DayStatus, string> = {
  DONE: 'Done',
  MISSED: 'Missed',
  TODAY: 'Today',
  PLANNED: 'Planned',
  REST: 'Rest',
  NO_PLAN: 'No plan',
}
const statusTones = {
  DONE: 'success',
  MISSED: 'amber',
  TODAY: 'accent',
  PLANNED: 'neutral',
  REST: 'neutral',
  NO_PLAN: 'neutral',
} as const satisfies Record<DayStatus, string>

function PlanDetails({ plan }: { plan: TrainingPlan }) {
  const extra = [
    ['Warm-up', plan.warmup],
    ['Guardrails', plan.guardrails],
    ['Optional', plan.optional],
  ] as const
  return (
    <>
      {plan.exercises.length > 0 && (
        <ul className="plan-exercises">
          {plan.exercises.map((exercise, index) => (
            <li key={`${exercise.name}-${index}`}>
              <span>{exercise.name}</span>
              <span className="muted">
                {exercise.setPrescription ??
                  [
                    exercise.sets != null ? `${exercise.sets} sets` : null,
                    exercise.reps ? `${exercise.reps} reps` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(extra.some(([, list]) => list.length > 0) ||
        plan.exercises.some((exercise) => exercise.rir || exercise.rest || exercise.notes)) && (
        <Disclosure label="Session guidance">
          {extra
            .filter(([, list]) => list.length > 0)
            .map(([title, list]) => (
              <div key={title}>
                <h3>{title}</h3>
                <ul className="prose-list">
                  {list.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          {plan.exercises.some((exercise) => exercise.rir || exercise.rest || exercise.notes) && (
            <div>
              <h3>Exercise cues</h3>
              <ul className="prose-list">
                {plan.exercises.map((exercise, index) => {
                  const cues = [
                    exercise.rir && `RIR ${exercise.rir}`,
                    exercise.rest && `Rest ${exercise.rest}`,
                    exercise.notes,
                  ].filter(Boolean)
                  return cues.length ? (
                    <li key={index}>
                      <strong>{exercise.name}</strong> · {cues.join(' · ')}
                    </li>
                  ) : null
                })}
              </ul>
            </div>
          )}
        </Disclosure>
      )}
    </>
  )
}

function SessionPanel({
  day,
  today,
  plan,
}: {
  day: DashboardDay
  today: string
  plan: ReturnType<typeof useQuery<TrainingPlan | null>>
}) {
  const { date, session, status } = day
  const rest = plan.data?.workoutType === 'REST'
  const action = session ? (
    <Button asChild variant="primary">
      <Link to={`/workouts/${session.id}`}>
        View workout
        <ArrowRight size={16} />
      </Link>
    </Button>
  ) : (
    plan.data && (
      <Button asChild variant="primary">
        <Link to={workoutLogUrl(date, plan.data.workoutType)}>
          {rest ? 'Log rest day' : date === today ? 'Start workout' : 'Log workout'}
          <ArrowRight size={16} />
        </Link>
      </Button>
    )
  )

  return (
    <section className="panel session-panel">
      <div className="session-top">
        <p className="eyebrow">
          <Dumbbell size={16} aria-hidden="true" />
          {date === today ? "Today's session" : fullDate(date)}
        </p>
        {!plan.isPending && !plan.isError && (
          <Badge tone={statusTones[status]}>
            <span className="status-dot" />
            {statusLabels[status]}
          </Badge>
        )}
      </div>
      {plan.isPending ? (
        <Loading compact label="Loading training plan" />
      ) : plan.isError ? (
        <ErrorState error={plan.error} retry={() => void plan.refetch()} />
      ) : plan.data ? (
        <>
          <h2>{plan.data.title}</h2>
          {plan.data.subtitle && <p className="muted session-subtitle">{plan.data.subtitle}</p>}
          <PlanDetails plan={plan.data} />
        </>
      ) : (
        <>
          <h2>{day.workoutType ? workoutType(day.workoutType) : 'No scheduled session'}</h2>
          <Empty
            message={
              session ? 'The workout record is available in your history.' : 'There is no training plan for this date.'
            }
            action={session ? undefined : <TextLink to={workoutLogUrl(date)}>Log a workout</TextLink>}
          />
        </>
      )}
      {action && (
        <div className="session-action">
          {action}
          {status !== 'DONE' && !plan.isError && plan.data && <DownloadGuide plan={plan.data} />}
        </div>
      )}
    </section>
  )
}

function WeekStrip({
  days,
  today,
  selection,
  onSelect,
}: {
  days: DashboardDay[]
  today: string
  selection: string
  onSelect: (date: string) => void
}) {
  return (
    <Panel
      title="Training week"
      className="week-panel"
      subtitle={days[0] && days.at(-1) ? dateRange(days[0].date, days.at(-1)?.date ?? days[0].date) : undefined}
    >
      <div className="week-days">
        {days.map((day) => (
          <button
            type="button"
            key={day.date}
            className="week-day"
            aria-pressed={day.date === selection}
            aria-current={day.date === today ? 'date' : undefined}
            onClick={() => onSelect(day.date)}
          >
            <span className="week-date">
              {dateLabel(day.date, { weekday: 'short' })} <b>{dateLabel(day.date, { day: 'numeric' })}</b>
            </span>
            <span className="week-type">{day.workoutType ? workoutType(day.workoutType) : 'No session'}</span>
            <span className={`week-status week-status-${statusTones[day.status]}`}>
              <span className="status-dot" />
              {statusLabels[day.status]}
            </span>
          </button>
        ))}
      </div>
    </Panel>
  )
}

function withDaysLogged(value: string, daysLogged: number) {
  return daysLogged > 0 ? `${value} · ${daysLogged}/7 days logged` : value
}

function WeeklySummary({ weekly }: { weekly: ReturnType<typeof useWeekly> }) {
  const data = weekly.data
  const stats = data
    ? [
        ['Adherence', formatValue(data.training.adherencePercentage, '%')],
        [
          'Average sleep',
          withDaysLogged(formatValue(data.recovery.averageSleepHours, 'h'), data.recovery.sleepDaysLogged),
        ],
        ['Average steps', withDaysLogged(formatValue(data.recovery.averageSteps), data.recovery.stepsDaysLogged)],
        ['Latest weight', formatValue(data.body.latestWeightKg, 'kg')],
        ['Weight change', formatChange(data.body.weightChangeKg, 'kg')],
      ]
    : []
  return (
    <Panel
      title="Weekly summary"
      subtitle={data && dateRange(data.period.start, data.period.end)}
      action={<CalendarRange size={18} className="panel-icon" aria-hidden="true" />}
    >
      {weekly.isError ? (
        <ErrorState error={weekly.error} retry={() => void weekly.refetch()} />
      ) : weekly.isPending ? (
        <Loading compact label="Loading weekly summary" />
      ) : stats.every(([, value]) => value === 'Not recorded') ? (
        <Empty message="No weekly check-ins yet." action={<TextLink to="/daily-log">Log today</TextLink>} />
      ) : (
        <dl className="stat-rows">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  )
}

function useWeekly() {
  return useQuery(queries.weekly())
}

function DailyCheckIn({ data }: { data: Dashboard }) {
  const latest = data.body.recentMetrics[0]
  const date = data.today.date
  return (
    <Panel title="Daily check-in" className="check-in-panel">
      <div className="check-in-row">
        <span className="check-icon">
          <ClipboardList size={17} aria-hidden="true" />
        </span>
        <div>
          <span>Daily log</span>
          <strong>{data.today.dailyLog ? 'Recorded' : 'Not recorded'}</strong>
        </div>
        <Button asChild variant="ghost" className="icon-button">
          <Link to={`/daily-log/${date}`} aria-label="Open daily log">
            <ArrowRight size={17} />
          </Link>
        </Button>
      </div>
      <div className="check-in-row">
        <span className="check-icon">
          <Scale size={17} aria-hidden="true" />
        </span>
        <div>
          <span>Latest weight{latest && ` · ${shortDate(latest.date)}`}</span>
          <strong>{formatValue(data.body.currentWeightKg, 'kg')}</strong>
        </div>
        <Button asChild variant="ghost" className="icon-button">
          <Link to="/measurements" aria-label="Open measurements">
            <ArrowRight size={17} />
          </Link>
        </Button>
      </div>
    </Panel>
  )
}

function BodyTarget({ body }: { body: Dashboard['body'] }) {
  const goal = body.goal
  return (
    <Panel
      title="Body target"
      subtitle="Current weight goal"
      action={<Target size={18} className="panel-icon" aria-hidden="true" />}
    >
      <p className="target-value">{formatValue(body.activeTargetKg, 'kg')}</p>
      {body.weightRemainingKg != null && <p className="muted">{formatValue(body.weightRemainingKg, 'kg')} remaining</p>}
      <dl className="stat-rows target-rows">
        <div>
          <dt>Baseline</dt>
          <dd>{formatValue(goal.baselineWeightKg, 'kg')}</dd>
        </div>
        <div>
          <dt>Later target</dt>
          <dd>
            {formatValue(goal.stage2MinKg)}–{formatValue(goal.stage2MaxKg, 'kg')}
          </dd>
        </div>
        <div>
          <dt>Daily calorie target</dt>
          <dd>{formatValue(goal.calorieTargetKcal, 'kcal')}</dd>
        </div>
      </dl>
    </Panel>
  )
}

function WeeklyTrends({ days, calorieTarget }: { days: DashboardDay[]; calorieTarget: number }) {
  const [metric, setMetric] = useState<(typeof trendOptions)[number]>('Weight')
  const points = days.map((day) => ({
    date: day.date,
    value:
      metric === 'Weight'
        ? day.weightKg
        : metric === 'Steps'
          ? day.steps
          : metric === 'Calories'
            ? day.estimatedCalories
            : day.sleepMinutes != null
              ? minutesToHours(day.sleepMinutes)
              : null,
  }))
  const from = days[0]?.date ?? ''
  const to = days.at(-1)?.date ?? ''
  return (
    <Panel title="Weekly trends" action={<Activity size={18} className="panel-icon" aria-hidden="true" />}>
      <Segments label="Trend metric" value={metric} items={trendOptions} onChange={setMetric}>
        <Suspense fallback={<Loading label="Loading chart" />}>
          <TrendChart
            title={metric}
            unit={trendUnits[metric]}
            points={points}
            from={from}
            to={to}
            target={metric === 'Calories' ? calorieTarget : undefined}
            emptyAction={
              <TextLink to={metric === 'Weight' ? '/measurements' : '/daily-log'}>
                {metric === 'Weight' ? 'Add measurement' : 'Open daily log'}
              </TextLink>
            }
          />
        </Suspense>
      </Segments>
    </Panel>
  )
}

function RecentSessions({ date }: { date: string }) {
  const recent = useQuery(queries.workoutPage(0, 7))
  return (
    <Panel title="Recent sessions" action={<TextLink to="/workouts">View all</TextLink>}>
      {recent.isPending ? (
        <Loading compact label="Loading sessions" />
      ) : recent.isError ? (
        <ErrorState error={recent.error} retry={() => void recent.refetch()} />
      ) : recent.data.workouts.length ? (
        <WorkoutTable recent workouts={recent.data.workouts.slice(0, 5)} />
      ) : (
        <Empty
          message="No workouts recorded yet."
          action={<TextLink to={workoutLogUrl(date)}>Log a workout</TextLink>}
        />
      )}
    </Panel>
  )
}

function TodayContent({ data, weekly }: { data: Dashboard; weekly: ReturnType<typeof useWeekly> }) {
  const today = data.today.date
  const mobile = useMedia(mobileMedia)
  const [selection, setSelection] = useState(today)
  const day = data.week.find((item) => item.date === selection) ?? data.week[0]
  const plan = useQuery(queries.plan(day?.date ?? today, day?.plannedWorkoutType ?? undefined))
  if (!day) return <Empty message="No training week available." />
  return (
    <div className="dashboard-layout">
      <div className="dashboard-main">
        <SessionPanel day={day} today={today} plan={plan} />
        {mobile && (
          <>
            <NextUp />
            <DailyCheckIn data={data} />
          </>
        )}
        <WeekStrip days={data.week} today={today} selection={selection} onSelect={setSelection} />
        <WeeklyTrends days={data.week} calorieTarget={data.body.goal.calorieTargetKcal} />
        {!mobile && (
          <div className="dashboard-bottom">
            <RecentSessions date={today} />
          </div>
        )}
      </div>
      <aside className="dashboard-rail" aria-label="Check-ins and goals">
        {!mobile && (
          <>
            <NextUp />
            <DailyCheckIn data={data} />
          </>
        )}
        <WeeklySummary weekly={weekly} />
        <BodyTarget body={data.body} />
      </aside>
      {mobile && (
        <div className="dashboard-bottom">
          <RecentSessions date={today} />
        </div>
      )}
    </div>
  )
}

export function TodayPage() {
  const dashboard = useQuery(queries.dashboard())
  const weekly = useWeekly()
  const date = dashboard.data?.today.date
  return (
    <>
      <PageHeader
        context="Training journal"
        title="Today"
        description={date && <time dateTime={date}>{fullDate(date)}</time>}
      />
      {dashboard.isPending ? (
        <Loading label="Loading dashboard" />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
      ) : (
        <TodayContent key={dashboard.data.today.date} data={dashboard.data} weekly={weekly} />
      )}
    </>
  )
}
