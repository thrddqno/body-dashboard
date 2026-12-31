import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { queries } from '../../api/queries'
import { Empty, ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { Disclosure, Table } from '../../components/ui'
import { dateRange, durationText, formatValue, recordDate, shiftDate } from '../../utils/format'
import { clockOf, clockText, sleepMinutes } from '../../utils/sleep'

const SleepChart = lazy(() => import('./SleepChart'))
const days = 14

/** When the last 14 nights were. */
export function SleepTiming({ today }: { today: string }) {
  const range = { from: shiftDate(today, 1 - days), to: today }
  const timing = useQuery(queries.sleepTiming(range))
  const { nights, averageWakeTime, earliestWakeTime, latestWakeTime, nightsMissingTimes } = timing.data ?? {}
  const text = (time: string | null) => (time ? clockText(clockOf(time)) : 'Not recorded')
  // Null when both are the same minute.
  const apart = sleepMinutes(earliestWakeTime?.slice(0, 5) ?? '', latestWakeTime?.slice(0, 5) ?? '')
  return (
    <Panel title="Sleep timing" subtitle={dateRange(range.from, range.to)}>
      {timing.isError ? (
        <ErrorState error={timing.error} retry={() => void timing.refetch()} />
      ) : !nights ? (
        <Loading label="Loading sleep timing" />
      ) : !nights.length ? (
        <Empty
          message="No sleep or wake times in the last 14 days."
          action={<TextLink to="/?check-in">Check in</TextLink>}
        />
      ) : (
        <>
          {nights.some((night) => night.sleepStart && night.wakeTime) && (
            <Suspense fallback={<Loading label="Loading chart" />}>
              <SleepChart timing={timing.data!} />
            </Suspense>
          )}
          <dl className="stat-rows">
            <div>
              <dt>Average wake time</dt>
              <dd>{averageWakeTime ? clockText(averageWakeTime) : 'Not recorded'}</dd>
            </div>
            {earliestWakeTime && latestWakeTime && (
              <div>
                <dt>Earliest to latest</dt>
                <dd>
                  {clockText(earliestWakeTime)} to {clockText(latestWakeTime)}
                  {apart && <span className="muted">{`, ${durationText(apart)} apart`}</span>}
                </dd>
              </div>
            )}
            <div>
              <dt>Nights without both times</dt>
              <dd>{`${nightsMissingTimes} of ${days}`}</dd>
            </div>
          </dl>
          <Disclosure label="View chart data">
            <Table label="Sleep timing chart data">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Sleep time</th>
                  <th scope="col">Wake time</th>
                  <th scope="col">Asleep</th>
                </tr>
              </thead>
              <tbody>
                {nights.map((night) => (
                  <tr key={night.date}>
                    <td>{recordDate(night.date)}</td>
                    <td>{text(night.sleepStart)}</td>
                    <td>{text(night.wakeTime)}</td>
                    <td>{night.sleepMinutes ? durationText(night.sleepMinutes) : formatValue(night.sleepMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Disclosure>
        </>
      )}
    </Panel>
  )
}
