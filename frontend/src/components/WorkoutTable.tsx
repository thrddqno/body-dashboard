import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { workoutFacts } from '../features/workouts/facts'
import { historyKey, historyUrl, type HistoryRow } from '../features/workouts/history'
import { isRest } from '../features/workouts/rest'
import { recordDate, workoutType } from '../utils/format'
import { Status } from './shared'
import { Badge, Table } from './ui'

export function WorkoutTable({ workouts }: { workouts: HistoryRow[] }) {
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
          <tr key={historyKey(workout)}>
            <th scope="row">
              <Link className="table-link" to={historyUrl(workout)}>
                {workoutType(workout.workoutType)}
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </th>
            <td>
              <time dateTime={workout.date}>{recordDate(workout.date)}</time>
            </td>
            <td>{isRest(workout.workoutType) ? <Badge>Rest</Badge> : <Status status={workout.status} />}</td>
            <td className="muted">{workoutFacts(workout).join(', ') || '–'}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
