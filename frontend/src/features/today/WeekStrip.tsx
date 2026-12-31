import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import type { DashboardDay } from '../../api/contracts'
import { invalidateMoves, queries } from '../../api/queries'
import { Button } from '../../components/ui'
import { useSave } from '../../hooks/useSave'
import { dateLabel, shortDate } from '../../utils/format'
import { DayMark } from './DayMark'
import { dayUrl } from './links'
import { dayDetail } from './model'
import { shownStatus, statusLabels } from './status'

type Props = { days: DashboardDay[]; today: string; selected: string }

/** The week in seven buttons, and what the selected day holds. A missed gym day can move to a free day from here. */
export function WeekStrip({ days, today, selected }: Props) {
  const navigate = useNavigate()
  const day = days.find((item) => item.date === selected)
  return (
    <section className="week" aria-label="Training week">
      <div className="week-head">
        <span>{`${shortDate(days[0]!.date)} – ${shortDate(days.at(-1)!.date)}`}</span>
        <GymDays days={days} today={today} />
      </div>
      <div className="week-strip">
        {days.map(({ date, status }) => (
          <button
            key={date}
            type="button"
            className={date === today ? 'is-today' : undefined}
            aria-pressed={date === selected}
            aria-label={[
              `${dateLabel(date, { weekday: 'long' })} ${dateLabel(date, { day: 'numeric' })}`,
              date === today && 'today',
              statusLabels[shownStatus(status)],
            ]
              .filter(Boolean)
              .join(', ')}
            onClick={() => date !== selected && void navigate(dayUrl(date, today), { replace: true })}
          >
            {dateLabel(date, { weekday: 'short' })}
            <b>{dateLabel(date, { day: 'numeric' })}</b>
            <DayMark status={status} />
            <span className={`status-${shownStatus(status).toLowerCase()}`}>{statusLabels[shownStatus(status)]}</span>
          </button>
        ))}
      </div>
      {day && <DayDetail day={day} days={days} today={today} />}
    </section>
  )
}

function GymDays({ days, today }: Pick<Props, 'days' | 'today'>) {
  const thisWeek = days.some((item) => item.date === today)
  const { data, isError } = useQuery(queries.weekly(thisWeek ? undefined : days[0]!.date))
  if (isError) return <span>Gym days could not load</span>
  if (!data) return null
  const { scheduledWorkouts, completedWorkouts } = data.training
  if (!scheduledWorkouts) return <span>No gym days</span>
  return (
    <span>
      <b>{`${completedWorkouts} of ${scheduledWorkouts}`}</b> gym days done
    </span>
  )
}

function DayDetail({ day, days, today }: { day: DashboardDay; days: DashboardDay[]; today: string }) {
  const cache = useQueryClient()
  const { text, moveTo, canUndo } = dayDetail(day, days, today)
  const change = useSave({
    save: async ({ from, to }: { from: string; to: string | null }) => {
      await (to ? api.moveWorkout(from, to) : api.undoMove(from))
    },
    onCommitted: () => invalidateMoves(cache),
  })
  return (
    <div className="day-detail" aria-live="polite">
      <div>
        <strong>{`${dateLabel(day.date, { weekday: 'long' })}${day.date === today ? ', today' : ''}`}</strong>
        <p>{text}</p>
      </div>
      {/* One button for both, and never disabled, so it keeps the focus while the day changes. */}
      {(moveTo || canUndo) && (
        <Button
          variant="primary"
          aria-disabled={change.isPending}
          onClick={() => change.submit({ from: day.date, to: moveTo })}
        >
          {moveTo ? `Move to ${dateLabel(moveTo, { weekday: 'short' })}` : 'Undo'}
        </Button>
      )}
    </div>
  )
}
