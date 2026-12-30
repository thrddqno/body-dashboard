import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Workout } from '../api/contracts'
import { workoutFacts } from '../features/workouts/facts'
import { recordDate, workoutType } from '../utils/format'
import { Status } from './shared'
import { Table } from './ui'

export function WorkoutTable({ workouts }: { workouts: Workout[] }) {
  return (
    <Table label="Workout history" className="history-table">
      <thead>
        <tr>
          <th scope="col">Session</th>
          <th scope="col">Date</th>
          <th scope="col">Status</th>
          <th scope="col">Result</th>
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
            <td className="muted">{workoutFacts(workout).join(', ') || '–'}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
