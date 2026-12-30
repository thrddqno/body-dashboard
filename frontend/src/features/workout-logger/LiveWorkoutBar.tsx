import { useQuery } from '@tanstack/react-query'
import { Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isApp } from '../../api/client'
import { ExerciseFigure } from '../exercises/ExerciseFigure'
import { DiscardWorkout } from './DiscardWorkout'
import { draftQuery, useOtherTabs } from './draftStorage'
import { Elapsed } from './Elapsed'
import { liveWorkout } from './liveWorkout'

/** The unfinished workout, at the bottom of every screen but its own. */
export function LiveWorkoutBar() {
  const draft = useQuery(draftQuery).data
  const [discarding, setDiscarding] = useState(false)
  useOtherTabs()
  // Android removes the card when the phone restarts or the app is updated.
  useEffect(() => {
    if (isApp && draft) void import('../../local/live').then(({ showLive }) => showLive(draft))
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
      <button type="button" className="live-stop" aria-label="Discard workout" onClick={() => setDiscarding(true)}>
        <Square size={20} fill="currentColor" aria-hidden="true" />
      </button>
      <DiscardWorkout draft={draft} open={discarding} close={() => setDiscarding(false)} />
    </section>
  )
}
