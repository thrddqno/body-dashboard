import { useQuery } from '@tanstack/react-query'
import { CalendarDays, ChartLine, Dumbbell, Menu, Moon, Plus, Scale } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Drawer } from 'vaul'
import { queries } from '../../api/queries'
import { formatValue, localDate, shortDate, workoutType } from '../../utils/format'
import { draftQuery } from '../workout-logger/draftStorage'
import { sessionUrl } from '../workouts/links'
import { isRest } from '../workouts/rest'

const tabs = [
  { to: '/', label: 'Today', icon: CalendarDays, also: [] },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell, also: ['/routines'] },
  { to: '/progress', label: 'Progress', icon: ChartLine, also: ['/measurements', '/analysis', '/training-year'] },
  { to: '/more', label: 'More', icon: Menu, also: ['/settings', '/daily-log'] },
]

/** `workout` skips the choice, for the home screen widget. */
function LogChooser({ open, workout, close }: { open: boolean; workout: boolean; close: () => void }) {
  const dashboard = useQuery({ ...queries.dashboard(), enabled: open })
  const draft = useQuery({ ...draftQuery, enabled: open })
  const today = dashboard.data?.today.date ?? localDate()
  const day = dashboard.data?.week.find((item) => item.date === today)
  const planned = day?.workoutType && !isRest(day.workoutType) ? workoutType(day.workoutType) : null
  const latest = dashboard.data?.body.recentMetrics[0]
  const weighed = latest?.date === today
  const workoutHint = draft.data
    ? `Continue ${workoutType(draft.data.type)}`
    : planned
      ? `${planned} is ${day?.status === 'DONE' ? 'done' : 'planned'} today`
      : 'Nothing planned today'
  const workoutLink = sessionUrl(draft.data?.date ?? today, day)
  if (open && workout && !dashboard.isError && !draft.isError) {
    // Records from before midnight are refreshed first, so the set is logged on the right day.
    const ready = !draft.isFetching && draft.isSuccess && !dashboard.isFetching && today === localDate()
    return ready && dashboard.isSuccess ? <Navigate to={workoutLink} replace /> : null
  }
  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && close()}>
      <Drawer.Portal>
        <Drawer.Overlay className="overlay-backdrop" />
        <Drawer.Content className="overlay-content bottom-sheet log-chooser">
          <div className="sheet-handle" aria-hidden="true" />
          <Drawer.Title className="overlay-title">What are you logging?</Drawer.Title>
          <Drawer.Description className="sr-only">Choose a workout, your weight or the daily log.</Drawer.Description>
          <Link replace className="log-tile log-workout" to={workoutLink}>
            <Dumbbell size={28} aria-hidden="true" />
            <span>
              <strong>Workout</strong>
              {workoutHint}
            </span>
          </Link>
          <Link replace className="log-tile log-weight" to={weighed ? '/measurements' : '/measurements?new'}>
            <Scale size={26} aria-hidden="true" />
            <strong>Weight</strong>
            <span>
              {weighed
                ? `Logged, ${formatValue(latest.weightKg, 'kg')}`
                : latest
                  ? `Last on ${shortDate(latest.date)}`
                  : 'Not logged yet'}
            </span>
          </Link>
          <Link replace className="log-tile log-day" to={`/daily-log/${today}`}>
            <Moon size={26} aria-hidden="true" />
            <strong>Daily log</strong>
            <span>{dashboard.data?.today.dailyLog ? 'Add or change' : 'Not logged yet'}</span>
          </Link>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

/** The chooser is part of the address, so Android's back button closes it and the widget can open it. */
export function PhoneNav() {
  const { pathname, state } = useLocation() as { pathname: string; state: { opened?: boolean } | null }
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const open = search.has('add')
  const link = ({ to, label, icon: Icon, also }: (typeof tabs)[number]) => {
    const active = to === '/' ? pathname === '/' : [to, ...also].some((path) => pathname.startsWith(path))
    return (
      <Link key={to} to={to} aria-current={active ? 'page' : undefined}>
        <span className="tab-icon">
          <Icon size={22} aria-hidden="true" />
        </span>
        {label}
      </Link>
    )
  }
  return (
    <>
      <nav className="mobile-nav" aria-label="Main navigation">
        {tabs.slice(0, 2).map(link)}
        <button
          type="button"
          className="log-button"
          aria-label="Log"
          aria-haspopup="dialog"
          onClick={() => void navigate('?add', { state: { opened: true } })}
        >
          <Plus size={26} aria-hidden="true" />
        </button>
        {tabs.slice(2).map(link)}
      </nav>
      <LogChooser
        open={open}
        workout={search.get('add') === 'workout'}
        close={() => {
          if (state?.opened) void navigate(-1)
          else setSearch({}, { replace: true })
        }}
      />
    </>
  )
}
