import { useQuery } from '@tanstack/react-query'
import { Square } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ExerciseFigure } from '../features/exercises/ExerciseFigure'
import { loggedSets } from '../features/workout-logger/draft'
import { draftQuery } from '../features/workout-logger/draftStorage'
import { liveWorkout, showLive } from './live'

/** The unfinished workout, above the tabs. */
export default function LiveWorkoutBar() {
  const draft = useQuery(draftQuery).data
  const live = draft && loggedSets(draft) > 0 ? liveWorkout(draft) : null
  // Android removes the card when the phone restarts or the app is updated.
  useEffect(() => {
    if (draft && loggedSets(draft) > 0) void showLive(draft)
  }, [draft])
  if (!draft || !live) return null
  return (
    <section className="live-bar" aria-label="Workout in progress">
      <Link to={live.path}>
        <ExerciseFigure name={draft.exercises[draft.current]!.name} />
        <span>
          <strong>{live.title}</strong>
          <span className="muted small">{live.text}</span>
          {live.total > 0 && <progress max={live.total} value={live.done} aria-label={live.detail} />}
        </span>
      </Link>
      <Link className="live-stop" to={`${live.path}&finish`} aria-label="Stop workout">
        <Square size={20} fill="currentColor" aria-hidden="true" />
      </Link>
    </section>
  )
}
