import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { queries } from '../../api/queries'
import { HeatLegend, HeatMap } from '../../components/HeatMap'
import { ErrorState, Loading, Panel } from '../../components/shared'
import { Button, Segments } from '../../components/ui'
import { dateLabel, formatValue, minutesToHours, shiftDate } from '../../utils/format'
import { dayUrl } from '../today/links'
import { weekday } from '../training-year/squares'
import { recoveryLevel, type RecoveryMetric } from './recovery'

const metrics: Record<string, RecoveryMetric> = { Sleep: 'sleepMinutes', Steps: 'steps' }
const legends = {
  Sleep: { less: 'No entry', more: '8 h or more' },
  Steps: { less: 'No entry', more: '10,000 or more' },
}

/** Sleep or steps on every day of the last 12 weeks. A day opens on Today. */
export function RecoveryMap({ today }: { today: string }) {
  const [shown, setShown] = useState<keyof typeof legends>('Sleep')
  const [selected, setSelected] = useState(today)
  const from = shiftDate(today, -weekday(today) - 11 * 7)
  const days = useQuery(queries.days({ from, to: today }))
  const byDate = new Map(days.data?.map((day) => [day.date, day]))
  const text = (date: string) => {
    const day = byDate.get(date)
    return (
      [
        day?.sleepMinutes != null && `${formatValue(minutesToHours(day.sleepMinutes), 'h')} sleep`,
        day?.steps != null && `${formatValue(day.steps)} steps`,
      ]
        .filter(Boolean)
        .join(', ') || 'Nothing recorded'
    )
  }
  return (
    <Panel title="Last 12 weeks" className="heat-panel">
      {days.isPending ? (
        <Loading label="Loading the last 12 weeks" />
      ) : days.isError ? (
        <ErrorState error={days.error} retry={() => void days.refetch()} />
      ) : (
        <Segments label="Shown on each day" value={shown} items={['Sleep', 'Steps']} onChange={setShown}>
          <HeatMap
            label={`${shown} by day`}
            from={from}
            to={today}
            level={(date) => recoveryLevel(metrics[shown]!, byDate.get(date)?.[metrics[shown]!])}
            describe={text}
            selected={selected}
            select={setSelected}
          />
          <HeatLegend {...legends[shown]} />
          <div className="heat-day">
            <p>
              <strong>{dateLabel(selected, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
              <span className="muted small">{text(selected)}</span>
            </p>
            <Button asChild>
              <Link to={dayUrl(selected, today)}>
                Open day
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </Segments>
      )}
    </Panel>
  )
}
