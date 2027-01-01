import { useQuery } from '@tanstack/react-query'
import type { DayTrends } from '../../api/contracts'
import { queries } from '../../api/queries'
import { ErrorState, Loading } from '../../components/shared'
import { dateLabel, formatValue, shortDate } from '../../utils/format'
import { clockOf, clockText, hoursText } from '../../utils/sleep'
import { bedtimeText, nightsChart, weightChart, weightText } from './trendText'

const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1)
const part = (value: number) => ({ '--part': value }) as React.CSSProperties
const weekday = (date: string, style: 'short' | 'long' | 'narrow' = 'short') => dateLabel(date, { weekday: style })

function Weight({ data, goalKg, mobile }: { data: DayTrends; goalKg: number; mobile: boolean }) {
  const { weight, date } = data
  const change = weightText(weight)
  const [width, height] = mobile ? [320, 200] : [400, 136]
  const chart = weightChart(weight, date, width, height, 12)
  return (
    <section className="trend panel" aria-label="Weight">
      <h2>{mobile ? 'Weight' : 'Weight, 7-day average'}</h2>
      {weight.averageKg == null ? (
        <p className="muted">No weigh-in in these 7 days.</p>
      ) : (
        <>
          <p className="trend-value">
            {formatValue(weight.averageKg)} <small>kg</small>
          </p>
          <p>
            {mobile
              ? `7-day average${change ? `, ${change.replace(' on the week before', '')}` : ''}`
              : change && upper(change)}
          </p>
        </>
      )}
      {weight.points.length > 0 && (
        <svg
          className="weight-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${weight.points.length} weigh-ins since ${shortDate(chart.first)}: ${weight.points
            .map((point) => `${shortDate(point.date)} ${formatValue(point.weightKg, 'kg')}`)
            .join(', ')}`}
        >
          {chart.dots.map((dot) => (
            <circle key={dot.date} cx={dot.x} cy={dot.y} r={mobile ? 7 : 4} />
          ))}
          <polyline points={chart.line} strokeWidth={mobile ? 6 : 3} />
        </svg>
      )}
      <p className="trend-axis muted">
        {!mobile && <span>{shortDate(chart.first)}</span>}
        <span>{`Goal ${formatValue(goalKg, 'kg')}`}</span>
        {!mobile && <span>{shortDate(date)}</span>}
      </p>
    </section>
  )
}

function Bedtime({ data }: { data: DayTrends }) {
  const { nights, averageSleepMinutes } = data
  const chart = nightsChart(nights)
  const latest = bedtimeText(nights)
  const hours = nights.some((night) => night.sleepMinutes != null)
  return (
    <section className="trend trend-bedtime panel" aria-label={chart ? 'Bedtime' : 'Sleep'}>
      <h2>{chart ? 'Bedtime' : 'Hours slept'}</h2>
      {latest && (
        <>
          <p className="trend-value">{latest.time}</p>
          <p>{latest.text}</p>
        </>
      )}
      {!latest && averageSleepMinutes != null && (
        <>
          <p className="trend-value">{hoursText(averageSleepMinutes)}</p>
          <p>Average this week. Add sleep times to see your bedtime.</p>
        </>
      )}
      {!latest && averageSleepMinutes == null && !hours && <p className="muted">No sleep recorded in these days.</p>}
      <ol className="night-rows">
        {(chart?.rows ?? nights).map((row, index) => {
          const night = nights[index]!
          const slept = night.sleepMinutes == null ? null : `${hoursText(night.sleepMinutes)} asleep`
          const [from, to] = 'from' in row ? [row.from, row.to] : [null, null]
          const text =
            from != null || to != null
              ? [
                  night.sleepStart && `asleep at ${clockText(clockOf(night.sleepStart))}`,
                  night.wakeTime && `awake at ${clockText(clockOf(night.wakeTime))}`,
                ]
                  .filter(Boolean)
                  .join(', ')
              : slept
          return (
            <li key={night.date}>
              <span aria-hidden="true">{weekday(night.date)}</span>
              <span className="sr-only">{`${weekday(night.date, 'long')}: ${text ?? 'not recorded'}`}</span>
              <div className="night-bar" aria-hidden="true">
                {from != null && to != null ? (
                  <i style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />
                ) : !chart && night.sleepMinutes != null ? (
                  <>
                    <i style={{ left: 0, width: `${Math.min(night.sleepMinutes / 600, 1) * 100}%` }} />
                    <em>{hoursText(night.sleepMinutes)}</em>
                  </>
                ) : (
                  <span>
                    {(from != null || to != null ? text && upper(text) : slept) ??
                      (chart ? 'No times yet' : 'Nothing yet')}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {chart && (
        <p className="trend-axis night-axis muted" aria-hidden="true">
          {chart.axis.map((time) => (
            <span key={time}>{time}</span>
          ))}
        </p>
      )}
    </section>
  )
}

function Steps({ data, mobile }: { data: DayTrends; mobile: boolean }) {
  const { average, weekBefore, days } = data.steps
  const most = Math.max(1, ...days.map((day) => day.steps ?? 0))
  const change =
    average == null || weekBefore == null
      ? null
      : average === weekBefore
        ? 'same as last week'
        : `${average > weekBefore ? 'up' : 'down'} from ${formatValue(weekBefore)}${mobile ? '' : ' last week'}`
  return (
    <section className="trend panel" aria-label="Steps">
      <h2>{mobile ? 'Steps' : 'Average steps'}</h2>
      {average == null ? (
        <p className="muted">No steps recorded this week.</p>
      ) : (
        <>
          <p className="trend-value">{formatValue(average)}</p>
          <p>{mobile ? `Daily average${change ? `, ${change}` : ''}` : change && upper(change)}</p>
        </>
      )}
      <ol className="step-bars">
        {days.map(({ date, steps }) => (
          <li key={date}>
            <span className="sr-only">
              {`${weekday(date, 'long')}: ${steps == null ? 'not recorded' : `${formatValue(steps)} steps`}`}
            </span>
            <b aria-hidden="true">{steps == null ? (mobile ? '–' : 'None') : !mobile && formatValue(steps)}</b>
            {steps != null && <i aria-hidden="true" style={part(steps / most)} />}
            <span aria-hidden="true">{weekday(date, mobile ? 'narrow' : 'short')}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Weight, bedtime and steps as they stood on a day. */
export function Trends({ date, goalKg, mobile }: { date: string; goalKg: number; mobile: boolean }) {
  const trends = useQuery(queries.trends(date))
  if (trends.isError) return <ErrorState error={trends.error} retry={() => void trends.refetch()} />
  if (!trends.data)
    return (
      <div className="trends trends-loading">
        <Loading label="Loading trends" />
      </div>
    )
  const weight = <Weight key="weight" data={trends.data} goalKg={goalKg} mobile={mobile} />
  const bedtime = <Bedtime key="bedtime" data={trends.data} />
  const steps = <Steps key="steps" data={trends.data} mobile={mobile} />
  return <div className="trends">{mobile ? [weight, steps, bedtime] : [weight, bedtime, steps]}</div>
}
