import { useQuery } from '@tanstack/react-query'
import { CalendarRange } from 'lucide-react'
import { Empty, ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { dateRange, formatChange, formatValue, shortTimestamp } from '../../utils/format'

import type { WeeklyAnalytics } from '../../api/contracts'
function withDaysLogged(value: string, daysLogged: number) {
  return daysLogged > 0 ? `${value} · ${daysLogged}/7 days logged` : value
}

function workoutsDone({ adherencePercentage, extraWorkouts }: WeeklyAnalytics['training']) {
  if (!(extraWorkouts > 0)) return formatValue(adherencePercentage, '%')
  const extra = `${extraWorkouts} extra`
  return adherencePercentage == null ? extra : `${formatValue(adherencePercentage, '%')} · ${extra}`
}

export function WeeklySummary({ weekly }: { weekly: ReturnType<typeof useQuery<WeeklyAnalytics>> }) {
  const data = weekly.data
  const stats = data
    ? [
        ['Workouts done', workoutsDone(data.training)],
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
      subtitle={
        data &&
        dateRange(data.period.start, data.period.end) +
          (data.syncedAt ? ` · Last synced ${shortTimestamp(data.syncedAt)}` : '')
      }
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
