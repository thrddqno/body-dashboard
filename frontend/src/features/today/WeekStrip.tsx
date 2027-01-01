import { useNavigate } from 'react-router-dom'
import type { DashboardDay } from '../../api/contracts'
import { dateLabel, shortDate, workoutType } from '../../utils/format'
import { DayMark } from './DayMark'
import { dayUrl } from './links'
import { weekCount } from './model'
import { shownStatus, statusLabels } from './status'

type Props = { days: DashboardDay[]; today: string; selected: string; mobile: boolean }

/** What a day of the strip is called: its workout when one is planned or done. */
function dayText(day: DashboardDay) {
  const status = shownStatus(day.status)
  const type = status === 'DONE' ? (day.session?.workoutType ?? day.workoutType) : day.workoutType
  return type && ['DONE', 'TODAY', 'PLANNED'].includes(status) ? workoutType(type) : statusLabels[status]
}

/** The week in seven buttons. */
export function WeekStrip({ days, today, selected, mobile }: Props) {
  const navigate = useNavigate()
  const { count, word } = weekCount(days, today)
  return (
    <section className="week" aria-label="Training week">
      <div className="week-head">
        {/* The title of a phone has only room for the weekday. */}
        <span>
          {mobile
            ? dateLabel(selected, { month: 'long', day: 'numeric' })
            : `${shortDate(days[0]!.date)} – ${shortDate(days.at(-1)!.date)}`}
        </span>
        <span>
          <b>{count}</b> {word}
        </span>
      </div>
      <div className="week-strip">
        {days.map((day) => {
          const { date } = day
          const status = shownStatus(day.status)
          const text = dayText(day)
          return (
            <button
              key={date}
              type="button"
              className={date === today ? 'is-today' : undefined}
              aria-pressed={date === selected}
              aria-label={[
                `${dateLabel(date, { weekday: 'long' })} ${dateLabel(date, { day: 'numeric' })}`,
                date === today && 'today',
                text,
                text !== statusLabels[status] && statusLabels[status],
              ]
                .filter(Boolean)
                .join(', ')}
              onClick={() => date !== selected && void navigate(dayUrl(date, today), { replace: true })}
            >
              {dateLabel(date, { weekday: 'short' })}
              <b>{dateLabel(date, { day: 'numeric' })}</b>
              <DayMark status={status} />
              <span className={`day-text status-${status.toLowerCase()}`}>{text}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
