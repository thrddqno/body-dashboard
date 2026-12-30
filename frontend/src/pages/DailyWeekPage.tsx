import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { WeeklyAnalytics } from '../api/contracts'
import { queries } from '../api/queries'
import { progressTabs } from '../app/navigation'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { Button } from '../components/ui'
import { WeeklyTrends } from '../features/progress/WeeklyTrends'
import { formatChange, formatValue, shortDate } from '../utils/format'

function Averages({ weekly }: { weekly: WeeklyAnalytics }) {
  const { recovery, training, body } = weekly
  const tiles = [
    ['Average sleep', formatValue(recovery.averageSleepHours, 'h'), 'tile-success'],
    ['Average steps', formatValue(recovery.averageSteps), ''],
    ['Workouts done', formatValue(training.adherencePercentage, '%'), ''],
    ['Weight change', formatChange(body.weightChangeKg, 'kg'), 'tile-accent'],
  ]
  return (
    <section aria-label="This week’s averages">
      <dl className="tiles">
        {tiles.map(([label, value, tone]) => (
          <div key={label} className={tone}>
            <dd className={value === 'Not recorded' ? 'tile-empty' : undefined}>{value}</dd>
            <dt>{label}</dt>
          </div>
        ))}
      </dl>
      <p className="muted small tiles-note">
        {shortDate(weekly.period.start)} to {shortDate(weekly.period.end)}
        {training.extraWorkouts > 0 &&
          ` · ${training.extraWorkouts} extra ${training.extraWorkouts === 1 ? 'workout' : 'workouts'}`}
        <br />
        {`Logged on ${recovery.sleepDaysLogged} (sleep) and ${recovery.stepsDaysLogged} (steps) days`}
      </p>
    </section>
  )
}

/** This week's sleep, steps and food. Entries are made in the check-in on Today. */
export function DailyWeekPage() {
  const dashboard = useQuery(queries.dashboard())
  const weekly = useQuery(queries.weekly())
  return (
    <>
      <PageHeader
        title="Progress"
        tabs={progressTabs}
        action={
          <Button asChild variant="primary">
            <Link to="/?check-in">
              <Plus size={17} aria-hidden="true" />
              <span className="action-label">Check in</span>
            </Link>
          </Button>
        }
      />
      <div className="page-stack">
        {weekly.isPending ? (
          <Loading compact label="Loading averages" />
        ) : weekly.isError ? (
          <ErrorState error={weekly.error} retry={() => void weekly.refetch()} />
        ) : (
          <Averages weekly={weekly.data} />
        )}
        {dashboard.isPending ? (
          <Loading label="Loading this week" />
        ) : dashboard.isError ? (
          <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
        ) : (
          <WeeklyTrends days={dashboard.data.week} calorieTarget={dashboard.data.body.goal.calorieTargetKcal} />
        )}
      </div>
    </>
  )
}
