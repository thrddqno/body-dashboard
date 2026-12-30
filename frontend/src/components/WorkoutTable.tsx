import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { WorkoutSummary } from '../api/contracts'
import { recordDate, workoutType } from '../utils/format'
import { Status } from './shared'
import { Table } from './ui'

export function WorkoutTable({ workouts, recent = false }: { workouts: WorkoutSummary[]; recent?: boolean }) {
  return (
    <Table label={recent ? 'Recent sessions' : 'Workout history'} className={recent ? 'recent-table' : 'history-table'}>
      <thead>
        <tr>
          <th scope="col">Session</th>
          <th scope="col">Date</th>
          <th scope="col">Status</th>
          {!recent && <th scope="col">Logged volume</th>}
        </tr>
      </thead>
      <tbody>
        {workouts.map((workout) => (
          <tr key={workout.id}>
            <th scope="row">
              <Link className="table-link" to={`/training/workouts/${workout.id}`}>
                {workoutType(workout.workoutType)}
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </th>
            <td>
              <time dateTime={workout.date}>{recordDate(workout.date)}</time>
            </td>
            <td>
              <Status status={workout.status} />
            </td>
            {!recent && <td className="muted">Unavailable</td>}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
