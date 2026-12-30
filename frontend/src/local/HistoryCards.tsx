import { useQuery } from '@tanstack/react-query'
import { Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Workout } from '../api/contracts'
import { queries } from '../api/queries'
import { statusOptions } from '../features/workouts/status'
import { dateLabel, durationText, formatValue, workoutType } from '../utils/format'
import { photosQuery } from './photos'
import { newRecords, workoutVolume } from './rules'

/** Workout history in the app, with photos and what was lifted. */
export default function HistoryCards({ workouts }: { workouts: Workout[] }) {
  const photos = useQuery(photosQuery).data ?? {}
  const all = useQuery(queries.workouts()).data ?? []
  return (
    <ul className="history-cards" aria-label="Workout history">
      {workouts.map((workout) => {
        const sets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
        const records = newRecords(all, workout).length
        const photo = photos[String(workout.id)]
        const badge = records > 0 && (
          <span className="record-badge">
            <Trophy size={14} aria-hidden="true" />
            {records} {records === 1 ? 'record' : 'records'}
          </span>
        )
        return (
          <li key={workout.id}>
            <Link to={`/training/workouts/${workout.id}`}>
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
                    {workout.status === 'COMPLETED' && sets > 0
                      ? `${sets} ${sets === 1 ? 'set' : 'sets'}, ${formatValue(Math.round(workoutVolume(workout)))} kg${workout.durationMinutes ? `, ${durationText(workout.durationMinutes)}` : ''}`
                      : statusOptions.find((option) => option.value === workout.status)?.label}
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
