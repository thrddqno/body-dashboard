import { Activity } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import type { DashboardDay } from '../../api/contracts'
import { Loading, Panel, TextLink } from '../../components/shared'
import { Segments } from '../../components/ui'
import { minutesToHours } from '../../utils/format'

const TrendChart = lazy(() => import('../../components/TrendChart'))

const trendOptions = ['Weight', 'Sleep', 'Steps', 'Calories'] as const
const trendUnits = { Weight: 'kg', Sleep: 'h', Steps: 'steps', Calories: 'kcal' }
export function WeeklyTrends({ days, calorieTarget }: { days: DashboardDay[]; calorieTarget: number }) {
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
            connectNulls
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
