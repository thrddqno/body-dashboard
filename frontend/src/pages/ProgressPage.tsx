import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Grid3x3, Ruler, Sparkles } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import type { Measurement, WeeklyAnalytics } from '../api/contracts'
import { queries } from '../api/queries'
import { ErrorState, Loading } from '../components/shared'
import { WeeklyTrends } from '../features/dashboard/WeeklyTrends'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { formatChange, formatValue, recordDate, shortDate, shortTimestamp } from '../utils/format'

/** Newest first. Positioned by date, so a gap between weigh-ins looks like one. */
function WeightLine({ metrics }: { metrics: Measurement[] }) {
  const first = metrics.at(-1)!
  const latest = metrics[0]!
  const day = (item: Measurement) => Date.parse(item.date) / 86_400_000
  const weights = metrics.map((item) => item.weightKg)
  const low = Math.min(...weights)
  const span = Math.max(...weights) - low || 1
  const points = [...metrics].reverse().map((item) => ({
    x: 8 + ((day(item) - day(first)) / (day(latest) - day(first) || 1)) * 284,
    y: 10 + (1 - (item.weightKg - low) / span) * 64,
  }))
  const end = points.at(-1)!
  return (
    <figure className="weight-line">
      <svg
        viewBox="0 0 300 84"
        role="img"
        aria-label={`From ${formatValue(first.weightKg, 'kg')} on ${recordDate(first.date)} to ${formatValue(latest.weightKg, 'kg')} on ${recordDate(latest.date)}`}
      >
        <polyline points={points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />
        <circle cx={end.x} cy={end.y} r="5" />
      </svg>
      <figcaption className="muted small">
        <span>{shortDate(first.date)}</span>
        <span>{shortDate(latest.date)}</span>
      </figcaption>
    </figure>
  )
}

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
      </p>
    </section>
  )
}

export function ProgressPage() {
  const mobile = useMedia(mobileMedia)
  const dashboard = useQuery(queries.dashboard())
  const weekly = useQuery(queries.weekly())
  const analysis = useQuery(queries.analysis())
  // Wider screens show all of this on Today.
  if (!mobile) return <Navigate to="/" replace />
  const body = dashboard.data?.body
  return (
    <div className="phone-page">
      <header className="phone-title">
        <h1>Progress</h1>
      </header>
      {dashboard.isPending ? (
        <Loading label="Loading weight" />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
      ) : (
        <section className="weight-card">
          <h2>Weight</h2>
          <p className="weight-value">{formatValue(body?.currentWeightKg, 'kg')}</p>
          {body?.weightRemainingKg != null && (
            <p className="muted">
              {body.weightRemainingKg > 0
                ? `${formatValue(body.weightRemainingKg, 'kg')} left to ${formatValue(body.activeTargetKg, 'kg')}`
                : `Target of ${formatValue(body.activeTargetKg, 'kg')} reached`}
            </p>
          )}
          {body && body.recentMetrics.length > 0 && <WeightLine metrics={body.recentMetrics} />}
        </section>
      )}
      {weekly.isPending ? (
        <Loading compact label="Loading averages" />
      ) : weekly.isError ? (
        <ErrorState error={weekly.error} retry={() => void weekly.refetch()} />
      ) : (
        <Averages weekly={weekly.data} />
      )}
      <nav className="phone-list" aria-label="More progress">
        <Link className="phone-row" to="/training-year">
          <span className="row-icon">
            <Grid3x3 size={20} aria-hidden="true" />
          </span>
          <span className="row-text">
            <strong>Training year</strong>
            <span className="muted small">Sets and kg, day by day</span>
          </span>
          <ChevronRight size={20} className="row-end" aria-hidden="true" />
        </Link>
        <Link className="phone-row" to="/analysis">
          <span className="row-icon">
            <Sparkles size={20} aria-hidden="true" />
          </span>
          <span className="row-text">
            <strong>AI analysis</strong>
            <span className="muted small">
              {analysis.data ? `Saved ${shortTimestamp(analysis.data.generatedAt)}` : 'None saved yet'}
            </span>
          </span>
          <ChevronRight size={20} className="row-end" aria-hidden="true" />
        </Link>
        <Link className="phone-row" to="/measurements">
          <span className="row-icon">
            <Ruler size={20} aria-hidden="true" />
          </span>
          <span className="row-text">
            <strong>All measurements</strong>
            <span className="muted small">Weight, waist and body fat</span>
          </span>
          <ChevronRight size={20} className="row-end" aria-hidden="true" />
        </Link>
      </nav>
      {dashboard.data && (
        <WeeklyTrends days={dashboard.data.week} calorieTarget={dashboard.data.body.goal.calorieTargetKcal} />
      )}
    </div>
  )
}
