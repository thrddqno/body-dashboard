import type { DashboardDay } from '../../api/contracts'
import { Panel } from '../../components/shared'
import { dateLabel, dateRange, workoutType } from '../../utils/format'

import { statusLabels, statusTones } from './status'
export function WeekStrip({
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
