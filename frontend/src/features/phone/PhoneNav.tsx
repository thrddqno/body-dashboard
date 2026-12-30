import { useQuery } from '@tanstack/react-query'
import { Play, Plus } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { inSection, sections } from '../../app/navigation'
import { localDate } from '../../utils/format'
import { draftQuery } from '../workout-logger/draftStorage'
import { liveWorkout } from '../workout-logger/liveWorkout'
import { workoutLogUrl } from '../workouts/links'

export function PhoneNav() {
  const { pathname } = useLocation()
  const draft = useQuery(draftQuery).data
  const tabs = sections.map((section) => {
    const { to, label, icon: Icon } = section
    return (
      <Link key={to} to={to} aria-current={inSection(section, pathname) ? 'page' : undefined}>
        <span className="tab-icon">
          <Icon size={22} aria-hidden="true" />
        </span>
        {label}
      </Link>
    )
  })
  return (
    <nav className="mobile-nav" aria-label="Main navigation">
      {tabs.slice(0, 2)}
      {/* Today's workout opens on its preview, where another one can be chosen before the timer starts. */}
      <Link
        className="nav-start"
        to={draft ? liveWorkout(draft).path : workoutLogUrl(localDate())}
        aria-label={draft ? 'Resume workout' : 'Log a workout'}
      >
        {draft ? <Play size={26} fill="currentColor" aria-hidden="true" /> : <Plus size={28} aria-hidden="true" />}
      </Link>
      {tabs.slice(2)}
    </nav>
  )
}
