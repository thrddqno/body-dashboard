import { useQuery } from '@tanstack/react-query'
import { Dumbbell, Footprints, Moon, TrendingUpDown } from 'lucide-react'
import { queries } from '../../api/queries'
import { ErrorState, Loading } from '../../components/shared'
import { CompareBars, Compared, Tile, Tiles } from '../../components/tiles'
import { formatChange, shiftDate, shortDate } from '../../utils/format'
import { counted } from '../workouts/facts'

const when = 'last week'

/** This week beside last week. */
export function WeekTiles({ today }: { today: string }) {
  const weekly = useQuery(queries.weekly())
  const lastWeek = useQuery(queries.weekly(shiftDate(today, -7))).data
  if (weekly.isPending) return <Loading compact label="Loading averages" />
  if (weekly.isError) return <ErrorState error={weekly.error} retry={() => void weekly.refetch()} />
  const { recovery, training, body, period } = weekly.data
  // A server from before weeks could be chosen answers with this week again.
  const before = lastWeek && lastWeek.period.end < period.start ? lastWeek : undefined
  const sleep = recovery.averageSleepHours
  const sleepBefore = before?.recovery.averageSleepHours
  return (
    <Tiles label="This week compared with last week">
      <Tile title="Average sleep" icon={Moon} value={sleep} unit="h" size="lead">
        <Compared now={sleep} before={sleepBefore} unit="h" when={when} />
        <CompareBars
          rows={[
            { label: 'This week', value: sleep },
            { label: 'Last week', value: sleepBefore },
          ]}
        />
        <p className="muted small">{`Logged on ${counted(recovery.sleepDaysLogged, 'day')}`}</p>
      </Tile>
      <Tile title="Average steps" icon={Footprints} value={recovery.averageSteps}>
        <Compared now={recovery.averageSteps} before={before?.recovery.averageSteps} when={when} />
        <p className="muted small">{`Logged on ${counted(recovery.stepsDaysLogged, 'day')}`}</p>
      </Tile>
      <Tile title="Workouts done" icon={Dumbbell} value={training.adherencePercentage} unit="%">
        <Compared
          now={training.adherencePercentage}
          before={before?.training.adherencePercentage}
          unit="%"
          when={when}
        />
        {training.extraWorkouts > 0 && (
          <p className="muted small">{`${counted(training.extraWorkouts, 'extra workout')}`}</p>
        )}
      </Tile>
      <Tile
        title="Weight change"
        icon={TrendingUpDown}
        value={body.weightChangeKg == null ? null : formatChange(body.weightChangeKg, 'kg')}
        size="wide"
      >
        {before?.body.weightChangeKg != null && (
          <p className="compared">{`${formatChange(before.body.weightChangeKg, 'kg')} ${when}`}</p>
        )}
        <p className="muted small">{`${shortDate(period.start)} to ${shortDate(period.end)}`}</p>
      </Tile>
    </Tiles>
  )
}
