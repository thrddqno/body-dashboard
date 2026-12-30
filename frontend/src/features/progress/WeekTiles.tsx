import { useQuery } from '@tanstack/react-query'
import { Dumbbell, Footprints, Moon, Scale, TrendingUpDown } from 'lucide-react'
import type { Measurement } from '../../api/contracts'
import { queries } from '../../api/queries'
import { ErrorState, Loading } from '../../components/shared'
import { CompareBars, Compared, Tile, Tiles } from '../../components/tiles'
import { formatChange, shiftDate, shortDate } from '../../utils/format'
import { counted } from '../workouts/facts'

const when = 'last week'

/** This week beside last week. With `recent` weigh-ins it is the short version for Today. */
export function WeekTiles({ today, recent }: { today: string; recent?: Measurement[] }) {
  const weekly = useQuery(queries.weekly())
  const lastWeek = useQuery(queries.weekly(shiftDate(today, -7))).data
  if (weekly.isPending) return <Loading compact label="Loading averages" />
  if (weekly.isError) return <ErrorState error={weekly.error} retry={() => void weekly.refetch()} />
  const { recovery, training, body, period } = weekly.data
  // A server from before weeks could be chosen answers with this week again.
  const before = lastWeek && lastWeek.period.end < period.start ? lastWeek : undefined
  const [latest, previous] = recent ?? []
  const sleep = recovery.averageSleepHours
  const sleepBefore = before?.recovery.averageSleepHours
  return (
    <Tiles label="This week compared with last week" pair={Boolean(recent)}>
      <Tile title="Average sleep" icon={Moon} value={sleep} unit="h" size={recent ? undefined : 'lead'}>
        <Compared now={sleep} before={sleepBefore} unit="h" when={when} />
        {!recent && (
          <CompareBars
            rows={[
              { label: 'This week', value: sleep },
              { label: 'Last week', value: sleepBefore },
            ]}
          />
        )}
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
      {recent ? (
        <Tile title="Weight" icon={Scale} value={latest?.weightKg} unit="kg">
          {previous && (
            <Compared
              now={latest!.weightKg}
              before={previous.weightKg}
              unit="kg"
              when={`on ${shortDate(previous.date)}`}
            />
          )}
        </Tile>
      ) : (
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
      )}
    </Tiles>
  )
}
