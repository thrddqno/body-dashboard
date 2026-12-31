import { useQuery } from '@tanstack/react-query'
import { CalendarDays, ChevronLeft, ChevronRight, Dumbbell, Share2 } from 'lucide-react'
import { lazy, Suspense, useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { isApp } from '../api/client'
import type { Dashboard, DashboardDay } from '../api/contracts'
import { queries } from '../api/queries'
import { ErrorState, Loading, NotFound, PageHeader } from '../components/shared'
import { Button } from '../components/ui'
import { WeekTiles } from '../features/progress/WeekTiles'
import { CheckIn } from '../features/today/CheckIn'
import { dayUrl, shareDayUrl } from '../features/today/links'
import { checkedIn, dayName, nextWorkout } from '../features/today/model'
import { NextUp } from '../features/today/NextUp'
import { WeekStrip } from '../features/today/WeekStrip'
import { WorkoutCard } from '../features/today/WorkoutCard'
import { weekday } from '../features/training-year/squares'
import type { WorkoutDraft } from '../features/workout-logger/draft'
import { draftQuery } from '../features/workout-logger/draftStorage'
import { workoutLogUrl } from '../features/workouts/links'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { useUnsavedChanges } from '../hooks/useUnsavedChanges'
import { dateLabel, isDate, shiftDate, shortDate, workoutType } from '../utils/format'

const WaitingChanges = isApp ? lazy(() => import('../local/WaitingChanges')) : null

/** The title opens a calendar, and the arrows change the week. */
function DayHeader({ date, today, mobile }: { date: string; today: string; mobile: boolean }) {
  const navigate = useNavigate()
  const arrow = (days: number, label: string, Icon: typeof ChevronLeft) => (
    <Button asChild variant="ghost" className="icon-button">
      <Link replace to={dayUrl(shiftDate(date, days), today)} aria-label={label}>
        <Icon size={22} aria-hidden="true" />
      </Link>
    </Button>
  )
  return (
    <header className="page-header day-header">
      <div className="page-heading">
        <div className="day-title">
          <h1>
            {date === today && <span className="sr-only">Today, </span>}
            {dateLabel(
              date,
              !mobile
                ? { weekday: 'long', month: 'long', day: 'numeric' }
                : date === today
                  ? { weekday: 'long' }
                  : { weekday: 'short', month: 'short', day: 'numeric' },
            )}
          </h1>
          <CalendarDays size={18} aria-hidden="true" />
          <input
            type="date"
            aria-label="Choose a day"
            value={date}
            onClick={(event) => event.currentTarget.showPicker()}
            onChange={(event) =>
              isDate(event.target.value) && void navigate(dayUrl(event.target.value, today), { replace: true })
            }
          />
        </div>
        {WaitingChanges && (
          <Suspense>
            <WaitingChanges />
          </Suspense>
        )}
      </div>
      <div className="day-steps">
        {date !== today && (
          <Button asChild>
            <Link replace to="/">
              Today
            </Link>
          </Button>
        )}
        {arrow(-7, 'Previous week', ChevronLeft)}
        {arrow(7, 'Next week', ChevronRight)}
      </div>
    </header>
  )
}

/** Stays on the page while the day changes, so the pressed day keeps the focus and the change is read out. */
function Today({ data, date }: { data: Dashboard; date: string }) {
  const mobile = useMedia(mobileMedia)
  const today = data.today.date
  const monday = shiftDate(date, -weekday(date))
  const thisWeek = data.week.some((item) => item.date === date)
  const other = useQuery({ ...queries.days({ from: monday, to: shiftDate(monday, 6) }), enabled: !thisWeek })
  const week = thisWeek ? data.week : other.data
  const draft = useQuery(draftQuery).data ?? null
  return (
    <div className="today">
      <DayHeader date={date} today={today} mobile={mobile} />
      {draft && draft.date !== date && (
        <section className="phone-list" aria-label="Unfinished workout">
          <Link className="phone-row" to={workoutLogUrl(draft.date)}>
            <span className="row-icon row-todo">
              <Dumbbell size={20} aria-hidden="true" />
            </span>
            <span className="row-text">
              <strong>Unfinished {workoutType(draft.type || 'workout')}</strong>
              <span className="muted small">{shortDate(draft.date)}</span>
            </span>
            <ChevronRight size={20} className="row-end" aria-hidden="true" />
          </Link>
        </section>
      )}
      {week ? (
        <WeekStrip days={week} today={today} selected={date} />
      ) : other.isError ? (
        <ErrorState error={other.error} retry={() => void other.refetch()} />
      ) : (
        <Loading label="Loading week" />
      )}
      <Day key={date} data={data} date={date} week={week} draft={draft} mobile={mobile} />
    </div>
  )
}

/** Everything of one day. Another day starts it again, so nothing typed moves along. */
function Day({
  data,
  date,
  week,
  draft,
  mobile,
}: {
  data: Dashboard
  date: string
  week: DashboardDay[] | undefined
  draft: WorkoutDraft | null
  mobile: boolean
}) {
  const today = data.today.date
  const day = week?.find((item) => item.date === date)
  const isToday = date === today
  const coming =
    useQuery({ ...queries.days({ from: shiftDate(today, 1), to: shiftDate(today, 7) }), enabled: isToday }).data ?? []
  const log = useQuery({ ...queries.dailyLog(date), enabled: date <= today }).data

  const [dirty, setDirty] = useState({ checkIn: false, note: false })
  const checkInDirty = useCallback((checkIn: boolean) => setDirty((current) => ({ ...current, checkIn })), [])
  const noteDirty = useCallback((note: boolean) => setDirty((current) => ({ ...current, note })), [])
  const unsaved = useUnsavedChanges(dirty.checkIn || dirty.note, 'What you entered for this day will be lost.')

  const trained = week?.some((item) => item.status === 'DONE')
  const next = nextWorkout(coming)
  const running = draft?.date === date
  const workoutFirst = running || day?.status === 'TODAY' || day?.status === 'MISSED' || date > today
  const workout = day && (
    <WorkoutCard
      key="workout"
      day={day}
      today={today}
      week={data.week}
      draft={draft}
      mobile={mobile}
      onDirty={noteDirty}
      ask={unsaved.ask}
    />
  )
  const checkIn = date <= today && (
    <CheckIn
      key="check-in"
      date={date}
      today={today}
      recent={data.body.recentMetrics}
      primary={!workoutFirst}
      mobile={mobile}
      onDirty={checkInDirty}
      unsaved={unsaved}
    />
  )
  const checkInFirst = mobile && !workoutFirst
  const first = checkInFirst ? checkIn : workout
  const second = checkInFirst ? workout : checkIn
  const allDone = isToday && day?.status === 'DONE' && !running && checkedIn(log)
  // On a wide screen the plan sits beside the workout, and the check-in gets a row of its own.
  const plan = isToday && <NextUp key="plan" />
  return (
    <>
      <div className={isToday ? 'today-bento' : undefined}>
        <div className="today-cards">
          {/* Keyed, so what is typed stays when the two change places. */}
          {[first, !mobile && plan, second]}
          {allDone && (
            <p className="muted all-done">
              {`All done.${next?.workoutType ? ` Next: ${workoutType(next.workoutType)}, ${dayName(next.date, today)}.` : ''}`}
            </p>
          )}
        </div>
        {isToday && <WeekTiles today={today} recent={data.body.recentMetrics} />}
        {mobile && plan}
      </div>
      {isApp && (date <= today || trained) && (
        <nav className="share-links" aria-label="Share">
          {date <= today && (
            <Button asChild>
              <Link to={shareDayUrl(date)}>
                <Share2 size={18} aria-hidden="true" />
                {isToday ? 'Share today' : 'Share day'}
              </Link>
            </Button>
          )}
          {trained && (
            <Button asChild>
              <Link to={`/week/${date}?share`}>
                <Share2 size={18} aria-hidden="true" />
                Share week
              </Link>
            </Button>
          )}
        </nav>
      )}
      {unsaved.question}
    </>
  )
}

export function TodayPage() {
  const dashboard = useQuery(queries.dashboard())
  const [search] = useSearchParams()
  const chosen = search.get('date')
  if (chosen && !isDate(chosen)) return <NotFound title="Date not found" message="Choose a valid date." />
  if (!dashboard.data)
    return (
      <>
        <PageHeader title="Today" />
        {dashboard.isError ? (
          <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
        ) : (
          <Loading label="Loading today" />
        )}
      </>
    )
  const date = chosen ?? dashboard.data.today.date
  return <Today data={dashboard.data} date={date} />
}
