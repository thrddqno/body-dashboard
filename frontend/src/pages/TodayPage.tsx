import { useQueries, useQuery } from '@tanstack/react-query'
import { Activity, ArrowRight, CalendarRange, ClipboardList, Dumbbell, Scale, Sparkles, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { lazy, Suspense, useState } from 'react'
import { queries } from '../api/queries'
import type { Dashboard, DateRange, TrainingPlan, WeeklyAnalytics, Workout } from '../api/contracts'
import { Badge, Button, Disclosure, Segments } from '../components/ui'
import { Empty, ErrorState, Loading, PageHeader, Panel, TextLink } from '../components/shared'
import { mobileMedia, useMedia } from '../utils/useMedia'
import { WorkoutTable } from '../components/WorkoutTable'
import { scheduledStatus, workoutLogUrl } from '../features/workouts'
import { dateLabel, dateRange, formatChange, formatValue, fullDate, shortDate, shiftDate, timestamp, weekFor, workoutType } from '../utils/format'

import { DownloadGuide } from '../features/session-guide/DownloadGuide'

const TrendChart = lazy(() => import('../components/TrendChart'))

const trendOptions = ['Weight', 'Sleep', 'Steps', 'Calories'] as const
const trendUnits = { Weight: 'kg', Sleep: 'h', Steps: 'steps', Calories: 'kcal' }
const tones = { Done: 'success', Missed: 'amber', Today: 'accent', Rest: 'neutral', Planned: 'neutral', 'No plan': 'neutral' } as const

function PlanDetails({ plan }: { plan: TrainingPlan }) {
  const extra = [['Warm-up', plan.warmup], ['Guardrails', plan.guardrails], ['Optional', plan.optional]] as const
  return <>
    {plan.exercises.length > 0 && <ul className="plan-exercises">
      {plan.exercises.map((exercise, index) => <li key={`${exercise.name}-${index}`}>
        <span>{exercise.name}</span>
        <span className="muted">{exercise.setPrescription ?? [exercise.sets != null ? `${exercise.sets} sets` : null, exercise.reps ? `${exercise.reps} reps` : null].filter(Boolean).join(' · ')}</span>
      </li>)}
    </ul>}
    {(extra.some(([, list]) => list.length > 0) || plan.exercises.some(exercise => exercise.rir || exercise.rest || exercise.notes)) && <Disclosure label="Session guidance">
      {extra.filter(([, list]) => list.length > 0).map(([title, list]) => <div key={title}>
        <h3>{title}</h3><ul className="prose-list">{list.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </div>)}
      {plan.exercises.some(exercise => exercise.rir || exercise.rest || exercise.notes) && <div>
        <h3>Exercise cues</h3><ul className="prose-list">{plan.exercises.map((exercise, index) => {
          const cues = [exercise.rir && `RIR ${exercise.rir}`, exercise.rest && `Rest ${exercise.rest}`, exercise.notes].filter(Boolean)
          return cues.length ? <li key={index}><strong>{exercise.name}</strong> · {cues.join(' · ')}</li> : null
        })}</ul>
      </div>}
    </Disclosure>}
  </>
}

function SessionPanel({ date, today, plan, records, workoutsPending }: {
  date: string; today: string; plan: ReturnType<typeof useSelectedPlan>; records: Workout[]; workoutsPending: boolean
}) {
  const session = records.find(record => record.status === 'COMPLETED' && record.workoutType !== 'REST')
    ?? records.find(record => record.status === 'MISSED' && record.workoutType !== 'REST')
    ?? records.find(record => record.status === 'PLANNED' && record.workoutType !== 'REST')
    ?? records.find(record => record.workoutType === 'REST')
  const rest = plan.data?.workoutType === 'REST'
  const status = scheduledStatus(date, today, plan.data, records)
  const action = session
    ? <Button asChild variant="primary"><Link to={`/workouts/${session.id}`}>View workout<ArrowRight size={16} /></Link></Button>
    : plan.data && <Button asChild variant="primary"><Link to={workoutLogUrl(date, plan.data.workoutType)}>
      {rest ? 'Log rest day' : date === today ? 'Start workout' : 'Log workout'}<ArrowRight size={16} />
    </Link></Button>

  return <section className="panel session-panel">
    <div className="session-top">
      <p className="eyebrow"><Dumbbell size={16} aria-hidden="true" />{date === today ? "Today's session" : fullDate(date)}</p>
      {!workoutsPending && !plan.isPending && !plan.isError && <Badge tone={tones[status]}><span className="status-dot" />{status}</Badge>}
    </div>
    {plan.isPending ? <Loading compact label="Loading training plan" /> : plan.isError ? <ErrorState error={plan.error} retry={() => void plan.refetch()} />
      : plan.data ? <>
        <h2>{plan.data.title}</h2>
        {plan.data.subtitle && <p className="muted session-subtitle">{plan.data.subtitle}</p>}
        <PlanDetails plan={plan.data} />
      </> : <>
        <h2>{session ? workoutType(session.workoutType) : 'No scheduled session'}</h2>
        <Empty message={session ? 'The workout record is available in your history.' : 'There is no training plan for this date.'}
          action={session ? undefined : <TextLink to={workoutLogUrl(date)}>Log a workout</TextLink>} />
      </>}
    {action && <div className="session-action">{action}{date === today && !session && !plan.isError && plan.data && <DownloadGuide plan={plan.data} />}</div>}
  </section>
}

function useSelectedPlan(date: string, records: Workout[]) {
  const type = records.find(record => record.status === 'PLANNED' && record.workoutType !== 'REST')?.workoutType
  return useQuery(queries.plan(date, type))
}

function WeekStrip({ range, today, selection, onSelect }: {
  range: DateRange; today: string; selection: string; onSelect: (date: string) => void
}) {
  const dates = Array.from({ length: 7 }, (_, index) => shiftDate(range.from, index))
  const plans = useQueries({ queries: dates.map(date => queries.plan(date)) })
  const workouts = useQuery(queries.workouts(range))
  const failedPlans = plans.filter(plan => plan.isError)
  const error = workouts.error ?? failedPlans[0]?.error
  const pending = workouts.isPending || plans.some(plan => plan.isPending)

  return <Panel title="Training week" className="week-panel" subtitle={dateRange(range.from, range.to)}>
    {error && <ErrorState error={error} retry={() => {
      if (workouts.isError) void workouts.refetch()
      failedPlans.forEach(plan => void plan.refetch())
    }} />}
    {pending && !error ? <Loading compact label="Loading training week" /> : <div className="week-days">
      {dates.map((date, index) => {
        const plan = plans[index]
        const records = workouts.data?.filter(record => record.date === date) ?? []
        const type = records.find(record => record.workoutType !== 'REST')?.workoutType ?? plan.data?.workoutType ?? records[0]?.workoutType
        const status = scheduledStatus(date, today, plan.data, records)
        const unavailable = (plan.isError || workouts.isError || plan.isPending || workouts.isPending) && records.length === 0
        return <button type="button" key={date} className="week-day" aria-pressed={date === selection}
          aria-current={date === today ? 'date' : undefined} onClick={() => onSelect(date)}>
          <span className="week-date">{dateLabel(date, { weekday: 'short' })} <b>{dateLabel(date, { day: 'numeric' })}</b></span>
          <span className="week-type">{type ? workoutType(type) : unavailable ? 'Unavailable' : 'No session'}</span>
          <span className={`week-status week-status-${unavailable ? 'neutral' : tones[status]}`}><span className="status-dot" />{unavailable ? 'Unknown' : status}</span>
        </button>
      })}
    </div>}
  </Panel>
}

function WeeklySummary({ weekly }: { weekly: ReturnType<typeof useWeekly> }) {
  const data = weekly.data
  const stats = data ? [
    ['Adherence', formatValue(data.training.adherencePercentage, '%')],
    ['Average sleep', formatValue(data.recovery.averageSleepHours, 'h')],
    ['Average steps', formatValue(data.recovery.averageSteps)],
    ['Latest weight', formatValue(data.body.latestWeightKg, 'kg')],
    ['Weight change', formatChange(data.body.weightChangeKg, 'kg')],
  ] : []
  return <Panel title="Weekly summary" subtitle={data && dateRange(data.period.start, data.period.end)} action={<CalendarRange size={18} className="panel-icon" aria-hidden="true" />}>
    {weekly.isError ? <ErrorState error={weekly.error} retry={() => void weekly.refetch()} />
      : weekly.isPending ? <Loading compact label="Loading weekly summary" />
      : stats.every(([, value]) => value === 'Not recorded')
        ? <Empty message="No weekly check-ins yet." action={<TextLink to="/daily-log">Log today</TextLink>} />
        : <dl className="stat-rows">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
  </Panel>
}

function useWeekly() {
  return useQuery(queries.weekly())
}

function DailyCheckIn({ data }: { data: Dashboard }) {
  const latest = data.body.recentMetrics[0]
  const date = data.today.date
  return <Panel title="Daily check-in" className="check-in-panel">
    <div className="check-in-row">
      <span className="check-icon"><ClipboardList size={17} aria-hidden="true" /></span>
      <div><span>Daily log</span><strong>{data.today.dailyLog ? 'Recorded' : 'Not recorded'}</strong></div>
      <Button asChild variant="ghost" className="icon-button"><Link to={`/daily-log/${date}`} aria-label="Open daily log"><ArrowRight size={17} /></Link></Button>
    </div>
    <div className="check-in-row">
      <span className="check-icon"><Scale size={17} aria-hidden="true" /></span>
      <div><span>Latest weight{latest && ` · ${shortDate(latest.date)}`}</span><strong>{formatValue(data.body.currentWeightKg, 'kg')}</strong></div>
      <Button asChild variant="ghost" className="icon-button"><Link to="/measurements" aria-label="Open measurements"><ArrowRight size={17} /></Link></Button>
    </div>
  </Panel>
}

function BodyTarget({ body }: { body: Dashboard['body'] }) {
  const goal = body.goal
  return <Panel title="Body target" subtitle="Current weight goal" action={<Target size={18} className="panel-icon" aria-hidden="true" />}>
    <p className="target-value">{formatValue(body.activeTargetKg, 'kg')}</p>
    {body.weightRemainingKg != null && <p className="muted">{formatValue(body.weightRemainingKg, 'kg')} remaining</p>}
    <dl className="stat-rows target-rows">
      <div><dt>Baseline</dt><dd>{formatValue(goal.baselineWeightKg, 'kg')}</dd></div>
      <div><dt>Later target</dt><dd>{formatValue(goal.stage2MinKg)}–{formatValue(goal.stage2MaxKg, 'kg')}</dd></div>
      <div><dt>Daily calorie target</dt><dd>{formatValue(goal.calorieTargetKcal, 'kcal')}</dd></div>
    </dl>
  </Panel>
}

function WeeklyTrends({ range, calorieTarget }: { range: DateRange; calorieTarget?: number }) {
  const [metric, setMetric] = useState<typeof trendOptions[number]>('Weight')
  const metrics = useQuery({ ...queries.measurements(range), enabled: metric === 'Weight' })
  const logs = useQuery({ ...queries.dailyLogs(range), enabled: metric !== 'Weight' })
  const active = metric === 'Weight' ? metrics : logs
  const points = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(range.from, index)
    const log = logs.data?.find(item => item.date === date)
    const value = metric === 'Weight' ? metrics.data?.find(item => item.date === date)?.weightKg
      : metric === 'Steps' ? log?.steps : metric === 'Calories' ? log?.estimatedCalories
        : log?.sleepMinutes != null ? log.sleepMinutes / 60 : null
    return { date, value: value ?? null }
  })
  return <Panel title="Weekly trends" action={<Activity size={18} className="panel-icon" aria-hidden="true" />}>
    <Segments label="Trend metric" value={metric} items={trendOptions} onChange={setMetric}>
      {active.isPending ? <Loading label="Loading trend" /> : active.isError
        ? <ErrorState error={active.error} retry={() => void active.refetch()} />
        : <Suspense fallback={<Loading label="Loading chart" />}><TrendChart title={metric} unit={trendUnits[metric]} points={points} from={range.from} to={range.to}
            target={metric === 'Calories' ? calorieTarget : undefined}
            emptyAction={<TextLink to={metric === 'Weight' ? '/measurements' : '/daily-log'}>{metric === 'Weight' ? 'Add measurement' : 'Open daily log'}</TextLink>} /></Suspense>}
    </Segments>
  </Panel>
}

function RecentSessions({ date }: { date: string }) {
  const recent = useQuery(queries.workoutPage(0, 7))
  return <Panel title="Recent sessions" action={<TextLink to="/workouts">View all</TextLink>}>
    {recent.isPending ? <Loading compact label="Loading sessions" /> : recent.isError
      ? <ErrorState error={recent.error} retry={() => void recent.refetch()} />
      : recent.data.workouts.length ? <WorkoutTable recent workouts={recent.data.workouts.slice(0, 5)} />
        : <Empty message="No workouts recorded yet." action={<TextLink to={workoutLogUrl(date)}>Log a workout</TextLink>} />}
  </Panel>
}

function LatestObservation() {
  const analysis = useQuery(queries.analysis())
  return <Panel title="Latest AI observation" className="ai-panel" action={<Sparkles size={18} className="panel-icon" aria-hidden="true" />}>
    {analysis.isPending ? <Loading compact label="Loading latest observation" /> : analysis.isError
      ? <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      : analysis.data ? <>
        <p className="muted small"><time dateTime={analysis.data.generatedAt}>{timestamp(analysis.data.generatedAt)}</time></p>
        <p className="observation-copy">{analysis.data.summary || analysis.data.interpretation[0] || 'No summary available.'}</p>
        <TextLink to="/analysis">Read analysis</TextLink>
      </> : <Empty message="No weekly analysis has been generated." action={<TextLink to="/analysis">Open AI analysis</TextLink>} />}
  </Panel>
}

function TodayContent({ data, range, weekly }: { data: Dashboard; range: DateRange; weekly: ReturnType<typeof useWeekly> }) {
  const today = data.today.date
  const mobile = useMedia(mobileMedia)
  const [selection, setSelection] = useState(today)
  const weekRecords = useQuery(queries.workouts(range))
  const records = weekRecords.data?.filter(record => record.date === selection) ?? []
  const plan = useSelectedPlan(selection, records)
  return <div className="dashboard-layout">
    <div className="dashboard-main">
      <SessionPanel date={selection} today={today} plan={plan} records={records} workoutsPending={weekRecords.isPending} />
      {mobile && <DailyCheckIn data={data} />}
      <WeekStrip range={range} today={today} selection={selection} onSelect={setSelection} />
      <WeeklyTrends range={range} calorieTarget={data.body.goal.calorieTargetKcal} />
      {!mobile && <div className="dashboard-bottom"><RecentSessions date={today} /><LatestObservation /></div>}
    </div>
    <aside className="dashboard-rail" aria-label="Check-ins and goals">
      {!mobile && <DailyCheckIn data={data} />}
      <WeeklySummary weekly={weekly} />
      <BodyTarget body={data.body} />
    </aside>
    {mobile && <div className="dashboard-bottom"><RecentSessions date={today} /><LatestObservation /></div>}
  </div>
}

export function TodayPage() {
  const dashboard = useQuery(queries.dashboard())
  const weekly = useWeekly()
  const date = dashboard.data?.today.date
  const period: WeeklyAnalytics['period'] | undefined = weekly.data?.period
  const range = period ? { from: period.start, to: period.end } : date ? weekFor(date) : null
  return <>
    <PageHeader context="Training journal" title="Today" description={date && <time dateTime={date}>{fullDate(date)}</time>} />
    {dashboard.isPending ? <Loading label="Loading dashboard" /> : dashboard.isError
      ? <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
      : range && <TodayContent key={dashboard.data.today.date} data={dashboard.data} range={range} weekly={weekly} />}
  </>
}
