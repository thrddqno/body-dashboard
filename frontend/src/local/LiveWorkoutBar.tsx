import { useQuery } from '@tanstack/react-query'
import { Square } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ExerciseFigure } from '../features/exercises/ExerciseFigure'
import { draftQuery } from '../features/workout-logger/draftStorage'
import { Elapsed } from '../features/workout-logger/Elapsed'
import { liveWorkout, showLive } from './live'

/** The unfinished workout, above the tabs. */
export default function LiveWorkoutBar() {
  const draft = useQuery(draftQuery).data
  // Android removes the card when the phone restarts or the app is updated.
  useEffect(() => {
    if (draft) void showLive(draft)
  }, [draft])
  if (!draft) return null
  const live = liveWorkout(draft)
  const exercise = draft.exercises[draft.current]
  return (
    <section className="live-bar" aria-label="Workout in progress">
      <Link to={live.path}>
        {exercise && <ExerciseFigure name={exercise.name} />}
        <span>
          <strong>
            {live.title}
            {draft.startedAt && (
              <span className="live-time">
                <Elapsed since={draft.startedAt} />
              </span>
            )}
          </strong>
          <span className="muted small">{live.text}</span>
          {live.total > 0 && <progress max={live.total} value={live.done} aria-label={live.detail} />}
        </span>
      </Link>
      <Link className="live-stop" to={`${live.path}&finish`} aria-label="Finish workout">
        <Square size={20} fill="currentColor" aria-hidden="true" />
      </Link>
    </section>
  )
}
