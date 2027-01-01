import { useQuery } from '@tanstack/react-query'
import { Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { workoutFacts } from '../features/workouts/facts'
import { historyKey, historyUrl, type HistoryRow } from '../features/workouts/history'
import { isRest } from '../features/workouts/rest'
import { statusOptions } from '../features/workouts/status'
import { dateLabel, workoutType } from '../utils/format'
import { photosQuery } from './photos'

/** Workout history in the app, with photos and what was lifted. */
export default function HistoryCards({ workouts }: { workouts: HistoryRow[] }) {
  const photos = useQuery(photosQuery).data ?? {}
  return (
    <ul className="history-cards" aria-label="Workout history">
      {workouts.map((workout) => {
        const records = workout.newRecords
        const facts = workoutFacts({ ...workout, newRecords: 0 })
        const photo = photos[String(workout.id)]
        const badge = records > 0 && (
          <span className="record-badge">
            <Trophy size={14} aria-hidden="true" />
            {records} {records === 1 ? 'record' : 'records'}
          </span>
        )
        return (
          <li key={historyKey(workout)}>
            <Link to={historyUrl(workout)}>
              {photo && (
                <span className="history-photo">
                  <img src={photo} alt="" loading="lazy" decoding="async" />
                  {badge}
                </span>
              )}
              <span className="history-text">
                <span>
                  <strong>{workoutType(workout.workoutType)}</strong>
                  <span className="muted small">
                    {facts.join(', ') ||
                      (!isRest(workout.workoutType) &&
                        statusOptions.find((option) => option.value === workout.status)?.label)}
                  </span>
                </span>
                <span className="muted small">
                  {dateLabel(workout.date, { weekday: 'short', month: 'short', day: 'numeric' })}
                  {!photo && badge}
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
