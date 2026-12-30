import { Link } from 'react-router-dom'
import type { DashboardDay } from '../../api/contracts'
import { dateLabel, fullDate, workoutType } from '../../utils/format'
import { DayMark } from './DayMark'
import { dayUrl } from './links'
import { statusLabels } from './status'

const short = { ...statusLabels, PLANNED: 'Plan', NO_PLAN: 'None' }

export function WeekStrip({ days, today, selected }: { days: DashboardDay[]; today: string; selected: string }) {
  return (
    <nav className="week-strip" aria-label="Training week">
      {days.map(({ date, status, workoutType: type }) => (
        <Link
          key={date}
          replace
          to={dayUrl(date, today)}
          aria-current={date === selected ? 'date' : undefined}
          aria-label={[fullDate(date), type && workoutType(type), statusLabels[status]].filter(Boolean).join(', ')}
        >
          <span>
            {dateLabel(date, { weekday: 'short' })} <b>{dateLabel(date, { day: 'numeric' })}</b>
          </span>
          <DayMark status={status} />
          {short[status]}
        </Link>
      ))}
    </nav>
  )
}
