import { useQuery } from '@tanstack/react-query'
import { queries } from '../../api/queries'
import { Empty, ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { WorkoutTable } from '../../components/WorkoutTable'
import { workoutLogUrl } from '../workouts/links'

export function RecentSessions({ date }: { date: string }) {
  const recent = useQuery(queries.workoutPage(0, 7))
  return (
    <Panel title="Recent sessions" action={<TextLink to="/training/history">View all</TextLink>}>
      {recent.isPending ? (
        <Loading compact label="Loading sessions" />
      ) : recent.isError ? (
        <ErrorState error={recent.error} retry={() => void recent.refetch()} />
      ) : recent.data.workouts.length ? (
        <WorkoutTable recent workouts={recent.data.workouts.slice(0, 5)} />
      ) : (
        <Empty
          message="No workouts recorded yet."
          action={<TextLink to={workoutLogUrl(date)}>Log a workout</TextLink>}
        />
      )}
    </Panel>
  )
}
